// The last battle of the war between King Leo and Cedric, on the field of the Tourney Grounds, once the player has the Rival Castle.
// They sound the horn at the banner there, and their side comes: soldiers, the more the more places hold with it, and the guards of
// their own homestead who are well. The other side comes on a few at a time (hosts.ts), and last of all whoever leads it: Cedric, or the
// King's champion, or for a house of the player's own first the one and then the other. Whose side one is on when the horn
// sounds is what the war ends for (slices/warSlice.ts's endWar). Whoever is beaten, or leaves, can sound it again.
import { create } from 'zustand';
import { exposeDebug } from '@/lib/debugHooks';
import { audio } from '@/lib/audio';
import type { Fellow } from './allies';
import { battle } from './battleGoal';
import { battleBanner } from './castleState';
import { useEnemyStore } from './combat';
import { KIND_FIGURE, type EnemyKind } from './data/enemies';
import { placeAt } from './data/worlds';
import { folkLook, villagerConfig } from './data/villagerLooks';
import { guardsHome } from './data/villagers';
import { worldEnv } from './env';
import { guardFighter } from './garrisonDays';
import { isWounded } from './garrisons';
import { getMountedRegion } from './ground';
import { beaten, foesOf, host, MEN_OF, sendAway, stillFights, tickHost, type Host } from './hosts';
import type { Target } from './interaction/types';
import { onKnockOut } from './knockOutHooks';
import { majorEventOn, registerMajorEvent } from './majorEvents';
import { plotSpot } from './plotRaiders';
import { activeQuestOf, useGameStore, type GameState } from './store/gameStore';
import { onSessionReset } from './store/sessionHooks';
import { bakeFloor, bakeWalkable, BUSY, type SiegeTarget } from './strongholdSiege';
import { isSummoned } from './summons';
import { placesWon, sideOf, type Side } from './war';

export const BATTLE_QUEST = 'last_battle';
export const BATTLE_WORLD = 'template-02';
/** the middle of the field, between the two pennants there, and where the banner can stand about it (metres) */
const MIDDLE = (() => { const [red, blue] = [placeAt(BATTLE_WORLD, 'redPennant'), placeAt(BATTLE_WORLD, 'bluePennant')]; return { x: (red.x + blue.x) / 2, z: (red.z + blue.z) / 2 }; })();
const ABOUT = [[0, 0], [4, 0], [8, 0], [0, 4], [0, -4], [8, 6], [8, -6], [12, 0]] as const;

/** how many come against one house and against both, how many at once, and how long it is from one to the next (seconds) */
const TO_BEAT = { one: 24, both: 30 }, PACE = { live: 7, every: 2 };
/** the soldiers of the player's side: so many, and one more for each place that holds with it */
const SOLDIERS = 3, SOLDIERS_MOST = 9, OWN_GUARDS_MOST = 4;
const LEADER: Record<'leo' | 'cedric', { kind: EnemyKind; name: string; tough: number }> = {
  cedric: { kind: 'cedric', name: 'Cedric the Bull', tough: 1.2 }, leo: { kind: 'royal', name: "Sir Roland, the King's champion", tough: 4 },
};

interface LastBattle { side: Side; host: Host; at: { x: number; z: number }; /** who still has to come, and who of them is there */ leaders: ('leo' | 'cedric')[]; leader?: number }
export const lastBattle: { on: LastBattle | null } = { on: null };
/** who fights there on the player's side, for whoever draws them */
export const useSoldiers = create<{ all: readonly Fellow[] }>(() => ({ all: [] }));
registerMajorEvent('lastBattle', () => !!lastBattle.on);

let banner: { x: number; y: number; z: number } | null = null;
onSessionReset(() => { lastBattle.on = null; banner = null; useSoldiers.setState({ all: [] }); });

const isAsked = (st: Pick<GameState, 'completedQuests'>) => activeQuestOf(st.completedQuests)?.id === BATTLE_QUEST;
/** where the banner stands on the field, once the story has come so far and the ground is there */
export function bannerSpot(st: Pick<GameState, 'completedQuests' | 'destination'>): typeof banner {
  if (st.destination !== BATTLE_WORLD || !(isAsked(st) || lastBattle.on)) return null;
  if (banner || getMountedRegion() !== BATTLE_WORLD) return banner;
  const floorAt = bakeFloor(BATTLE_WORLD), walkable = bakeWalkable(BATTLE_WORLD);
  for (const [dx, dz] of ABOUT) {
    const x = MIDDLE.x + dx, z = MIDDLE.z + dz, y = floorAt(x, z);
    if (y !== undefined && walkable(x, z)) return (banner = { x, y, z });
  }
  return null;
}

/** Who comes for the player: soldiers of the side they are on, or people of the places that hold with them, and their own guards. */
export function musterFor(st: GameState, at: { x: number; z: number }): Fellow[] {
  const side = sideOf(st), many = Math.min(SOLDIERS_MOST, SOLDIERS + placesWon(st)), day = worldEnv.dayCount;
  const guards = st.villagers.filter((v) => guardsHome(v) && !isWounded(v, day)).slice(0, OWN_GUARDS_MOST);
  // (two rows behind the banner, and nobody in or on what stands about there: the lists have a figure to ride at)
  const walkable = bakeWalkable(BATTLE_WORLD), inRow = (row: number) => Array.from({ length: 2 * SOLDIERS_MOST }, (_, i) => ({ x: at.x + (i - 4) * 1.8, z: at.z + 2.5 + row * 2 })).filter(({ x, z }) => walkable(x, z));
  const rows = [inRow(0), inRow(1)], post = (i: number, row: number) => rows[row][i] ?? { x: at.x, z: at.z + 2.5 + row * 2 };
  const soldiers = Array.from({ length: many }, (_, i): Fellow => {
    const id = `soldier ${i}`, name = side === 'leo' ? 'Royal Knight' : side === 'cedric' ? "Cedric's man" : 'Volunteer';
    const loadout = (['sword_shield', 'halberd', 'bow'] as const)[i % 3];
    const look = side === 'own' ? { ...folkLook({ id, name }), name } : { ...KIND_FIGURE[side === 'leo' ? 'royal' : 'shieldedElite'], name };
    return { id, name, world: BATTLE_WORLD, look, loadout, health: 24, strike: 3, every: loadout === 'bow' ? 2.4 : 1.6, post: post(i, 0) };
  });
  return [...soldiers, ...guards.map((v, i): Fellow => {
    const { hp, dmg, cd } = guardFighter(v, st, day);
    return { id: v.id, name: v.name, world: BATTLE_WORLD, look: villagerConfig(v), loadout: v.loadout, tier: v.loadoutTier, gear: v.gear, health: hp, strike: dmg, every: cd, post: post(i, 1), villager: v };
  })];
}

const FOR: Record<Side, string> = { leo: 'King Leo', cedric: 'Cedric the Bull', own: 'your own house' };

export function soundTheHorn(): boolean {
  const st = useGameStore.getState(), at = bannerSpot(st);
  if (!at || lastBattle.on || !isAsked(st)) return false;
  const busy = majorEventOn();
  if (busy) {
    st.notify(`You cannot begin the battle while ${BUSY[busy]}.`);
    return false;
  }
  const side = sideOf(st), leaders = [...foesOf(side)], toBeat = leaders.length > 1 ? TO_BEAT.both : TO_BEAT.one;
  lastBattle.on = { side, host: host(toBeat), at, leaders };
  battle.now = { title: 'The last battle', words: 'Beat back the enemy', have: 0, need: toBeat };
  useSoldiers.setState({ all: musterFor(st, at) });
  audio.play('horn', 1);
  audio.play('warcry', 0.8);
  st.notify(`The horn sounds! Your side stands with you, for ${FOR[side]}. Here they come!`, true, 'horn');
  return true;
}

export function endLastBattle(why: 'won' | 'left' | 'knocked'): void {
  const { on } = lastBattle;
  if (!on) return;
  lastBattle.on = null;
  battle.now = null;
  sendAway([...on.host.sent, ...(on.leader === undefined ? [] : [on.leader])]);
  useSoldiers.setState({ all: [] });
  const st = useGameStore.getState();
  if (why === 'won') return st.endWar(on.side);
  // (a battle that is lost gives Cedric back to his men, if he had fallen in it already)
  if (st.defeatedCedric && on.side !== 'cedric') st.freeCedric();
  st.notify('The battle is lost for today, but not the war. Gather your strength, and sound the horn again.', true, 'flag');
}
onKnockOut(() => endLastBattle('knocked'));

/** One frame of it. */
export function tickLastBattle(dt: number): void {
  const { on } = lastBattle, st = useGameStore.getState();
  battleBanner.at = bannerSpot(st);
  if (!on) return;
  if (st.destination !== BATTLE_WORLD) return endLastBattle('left');
  if (getMountedRegion() !== BATTLE_WORLD) return;
  if (on.leader !== undefined) {
    if (stillFights(on.leader)) return;
    on.leader = undefined;
    on.leaders.shift();
    if (!on.leaders.length) return endLastBattle('won');
  }
  if (beaten(on.host) < on.host.toBeat) {
    tickHost(on.host, dt, BATTLE_WORLD, on.at, foesOf(on.side).flatMap((house) => [...MEN_OF[house]]), PACE);
    if (battle.now) battle.now.have = beaten(on.host);
    return;
  }
  const whose = on.leaders[0], { kind, name, tough } = LEADER[whose], from = plotSpot(BATTLE_WORLD, on.at);
  if (!from) return;
  // (he breaks for nobody here, whatever he has done before: it is his final stand)
  useEnemyStore.getState().spawn(kind, from.x, from.z, false, undefined, false, kind === 'cedric', tough, false, BATTLE_WORLD);
  const leader = useEnemyStore.getState().enemies.at(-1)!;
  leader.mob.alertT = 600;
  if (whose === 'leo') leader.who = { name, look: { ...KIND_FIGURE.royal, name }, arms: { weapon: 'greatsword', shield: false }, crest: 'lion' };
  on.leader = leader.id;
  battle.now = { title: 'The last battle', words: `Beat ${name}`, have: 0, need: 1 };
  audio.play('warcry', 1);
  st.notify(whose === 'cedric' ? 'Cedric the Bull walks onto the field: "Then let us end it, you and I!"' : 'Sir Roland walks onto the field: "In the King\'s name, lay down your sword!"', true, 'swords');
}

/** How it all has ended is told once the ceremony is over and the player is at nothing else (the realm's page of the lore has it again). */
export function tellTheEnd(st: GameState): void {
  if (st.war.ending && !st.war.ending.told && !st.ceremony && !isSummoned() && st.panel === 'none' && !lastBattle.on) st.setPanel('epilogue');
}

/** What can be done at the banner on the field. */
export function battleTargets(st: GameState): SiegeTarget[] {
  const at = lastBattle.on ? null : bannerSpot(st);
  return at ? [{ x: at.x, z: at.z, y: at.y + 1.2, range: 3, t: { id: 'battle:begin', kind: 'siege', duration: 2, actionable: true, label: `Sound the horn for the last battle, for ${FOR[sideOf(st)]}` } satisfies Target }] : [];
}
export function battleAct(): void { soundTheHorn(); }

exposeDebug('__kkbattle', { state: lastBattle, begin: soundTheHorn, end: endLastBattle });
