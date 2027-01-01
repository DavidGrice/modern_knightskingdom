// The siege of the Rival Castle, which the war between King Leo and Cedric turns on (war.ts): the one time in the story that a castle
// is taken. Its rules are those of the siege of an outlaw stronghold (strongholdSiege.ts), and it uses the same camp and the same
// engines:
// - the CAMP, raised with E held at its marker beside the way to the gate, once the story asks for the castle. A ram stands ready
//   before the gate then; whatever engines the player has at home can be set up beside it;
// - the GATE: shots, powder and the ram wear it down (gateBlows.ts), while those who hold the castle come round from behind. What it
//   has lost it has lost until the next day, so whoever is beaten can go on where they were;
// - the COURT: the gate falls, the castle opens (castleGates.ts), and its men come out;
// - its KEEPER, last of all, on the bridge. With them beaten the castle is the player's, and is one of their settlements.
//
// Whose men they are goes by whom the player serves: Cedric's, or King Leo's knights, who have taken it while the Bull was away.
import { exposeDebug } from '@/lib/debugHooks';
import { audio } from '@/lib/audio';
import { ownToWorld, worldToOwn } from '@/lib/math';
import { UNIT } from '@/lib/scale';
import { capital, inSentence } from '@/lib/words';
import type { AssaultWords } from './assault';
import { battle } from './battleGoal';
import { CASTLE_QUEST, castleSiege, castleSiegeAt, DOOR } from './castleState';
import { useEnemyStore } from './combat';
import { gameClock } from './clock';
import { CASTLE_AT } from './data/castles';
import { KIND_FIGURE, type EnemyKind } from './data/enemies';
import { CEDRIC_GROUND, CEDRIC_WORLD } from './data/world';
import { placeAt, WORLD_DESTINATION_BY_ID } from './data/worlds';
import { worldEnv } from './env';
import { onGateBlow } from './gateBlows';
import { isFree } from './garrisons';
import { getMountedRegion } from './ground';
import { beaten, foesOf, host, MEN_OF, sendAway, stillFights, tickHost, type Host } from './hosts';
import type { Target } from './interaction/types';
import { onKnockOut } from './knockOutHooks';
import { majorEventOn } from './majorEvents';
import { activeQuestOf, useGameStore, type GameState } from './store/gameStore';
import { onSessionReset } from './store/sessionHooks';
import { bakeFloor, bakeWalkable, BUSY, deployFrom, packUp, placesAbout, setUpOffer, SIEGE_HOLD, standRam, type Front, type SiegeTarget } from './strongholdSiege';
import { sideOf } from './war';

const FOOT = CASTLE_AT[CEDRIC_WORLD];
const NAME = inSentence(WORLD_DESTINATION_BY_ID[CEDRIC_WORLD].name);
const spot = (u: number, v: number) => ownToWorld(FOOT, u, v);
/** the raised bridge, before the gate: what has to be struck, and how near a blow must land to tell (metres) */
const GATE_AT = spot(0, -80 * UNIT);
const TELLS = 3.6;
/** half as wide as the castle is, with its towers, and where its front is, as one comes to it (metres) */
const HALF = 7.5, FRONT = -90 * UNIT;
const FRONT_OF: Front = {
  gate: GATE_AT, out: (({ x, z }) => ({ x: x - GATE_AT.x, z: z - GATE_AT.z }))(spot(0, -80 * UNIT + 1)),
  within: (x, z) => { const { u, v } = worldToOwn(FOOT, x, z); return Math.abs(u) < HALF && v < FRONT + 1; },
};
/** where the camp can stand, as one looks at the castle (metres): beside the way, for in the middle of it is the Bull's own */
const MARKERS = [[14, 13], [9, 12], [-9, 12], [11, 16], [-11, 16], [8, 9], [-8, 9], [-14, 14]] as const;
/** where those within come to, and their keeper last of all: before the end of the bridge */
const BEFORE_IT = spot(0, 5), ON_THE_BRIDGE = spot(0, 1.5);

/** how many come out while the gate holds, all in all and at once, and after it has fallen */
const SALLIES = { live: 2, every: 14 }, COURT = { live: 5, every: 3.5 }, IN_THE_COURT = 12;
const KEEPER: Record<'leo' | 'cedric', { kind: EnemyKind; name: string; tough: number }> = {
  cedric: { kind: 'gilbert', name: 'Gilbert the Bad', tough: 2.4 },
  leo: { kind: 'royal', name: 'Sir Baldwin the Tall', tough: 2.8 },
};

/** the two hosts of it: those who come out while the gate holds, and those within */
let sallies: Host | null = null, court: Host | null = null;

/** whose men hold the castle, for a player on that side */
const heldBy = (st: Pick<GameState, 'alliance'>) => foesOf(sideOf(st))[0];
const isAsked = (st: Pick<GameState, 'completedQuests'>) => activeQuestOf(st.completedQuests)?.id === CASTLE_QUEST;

/** what the gate can still take today */
const doorLeft = (): number => (castleSiege.door.day === worldEnv.dayCount ? castleSiege.door.left : DOOR);

/** the first of them that is free; looked for again after so long (ms), for what stood there may have gone on (a cart, a horse) */
let marker: { at: { x: number; y: number; z: number } | null; t: number } | null = null;
const LOOKED = 1000;
onSessionReset(() => { marker = null; });
function markerNow(): { x: number; y: number; z: number } | null {
  if (getMountedRegion() !== CEDRIC_WORLD) return null;
  const t = gameClock.now();
  if (marker && t - marker.t < LOOKED) return marker.at;
  const floorAt = bakeFloor(CEDRIC_WORLD), walkable = bakeWalkable(CEDRIC_WORLD);
  let at: { x: number; y: number; z: number } | null = null;
  for (const [u, v] of MARKERS) {
    const { x, z } = spot(u, v), y = floorAt(x, z);
    if (y !== undefined && walkable(x, z)) { at = { x, y, z }; break; }
  }
  marker = { at, t };
  return at;
}

export function raiseCastleCamp(): boolean {
  const st = useGameStore.getState(), at = markerNow();
  if (!at || castleSiege.on || !isAsked(st) || st.destination !== CEDRIC_WORLD) return false;
  const busy = majorEventOn();
  if (busy) {
    st.notify(`You cannot begin a siege while ${BUSY[busy]}.`);
    return false;
  }
  castleSiege.on = { stage: 'camp', camp: at, ...placesAbout(FRONT_OF.out, at) };
  castleSiege.door = { left: doorLeft(), day: worldEnv.dayCount };
  sallies = host(40);
  sallies.timer.spawnTimer = SALLIES.every;
  court = null;
  standRam(st, CEDRIC_WORLD, FRONT_OF, 'warcart');
  audio.play('horn', 0.8);
  st.notify('Your camp stands before the Rival Castle, and a ram is ready. Push it against the gate!', true, 'flag');
  return true;
}

export type CastleEnd = 'won' | 'abandoned' | 'left' | 'knocked';
export function endCastleSiege(why: CastleEnd): void {
  const { on } = castleSiege;
  if (!on) return;
  castleSiege.on = null;
  battle.now = null;
  sendAway([...(sallies?.sent ?? []), ...(court?.sent ?? []), ...(on.keeper !== undefined && why !== 'won' ? [on.keeper] : [])]);
  sallies = court = null;
  const st = useGameStore.getState();
  packUp(st, CEDRIC_WORLD);
  if (why === 'won') {
    const { x, z } = placeAt(CEDRIC_WORLD, 'plot');
    return st.takeCastle({ x, z, y: bakeFloor(CEDRIC_WORLD)(x, z) ?? CEDRIC_GROUND });
  }
  if (why === 'left' || why === 'abandoned') st.notify('You give up the siege of the Rival Castle. Until midnight its gate stays as it is, and then they repair it.', true, 'flag');
}
onKnockOut(() => endCastleSiege('knocked'));

/** a blow lands somewhere: whether it was the gate that took it */
onGateBlow((world, x, z, harm) => {
  const on = castleSiegeAt(world);
  if (on?.stage !== 'camp' || Math.hypot(x - GATE_AT.x, z - GATE_AT.z) > TELLS) return false;
  castleSiege.door = { left: Math.max(0, doorLeft() - harm), day: worldEnv.dayCount };
  return true;
});

/** One frame of it. */
export function tickCastleSiege(dt: number): void {
  const { on } = castleSiege;
  if (!on) return;
  const st = useGameStore.getState();
  if (st.destination !== CEDRIC_WORLD) return endCastleSiege('left');
  if (getMountedRegion() !== CEDRIC_WORLD) return;
  const whose = heldBy(st), men = MEN_OF[whose];
  if (on.stage === 'camp') {
    if (doorLeft() > 0) return tickHost(sallies!, dt, CEDRIC_WORLD, on.camp, men, SALLIES);
    on.stage = 'court';
    court = host(IN_THE_COURT);
    battle.now = { title: capital(NAME), words: 'Beat those who hold the castle', have: 0, need: IN_THE_COURT };
    audio.play('explosion', 0.8);
    audio.play('horn', 0.9);
    st.notify('The gate is down! They are coming out!', true, 'gate');
  }
  if (on.stage === 'court') {
    tickHost(court!, dt, CEDRIC_WORLD, BEFORE_IT, men, COURT);
    const down = beaten(court!);
    if (battle.now) battle.now.have = down;
    if (down < IN_THE_COURT) return;
    const { kind, name, tough } = KEEPER[whose], enemies = useEnemyStore.getState();
    enemies.spawn(kind, ON_THE_BRIDGE.x, ON_THE_BRIDGE.z, false, undefined, false, false, tough, false, CEDRIC_WORLD);
    const keeper = useEnemyStore.getState().enemies.at(-1)!;
    keeper.mob.alertT = 600;
    if (kind === 'royal') keeper.who = { name, look: { ...KIND_FIGURE.royal, name }, arms: { weapon: 'greatsword', shield: false }, crest: 'lion' };
    Object.assign(on, { stage: 'keeper', keeper: keeper.id });
    battle.now = { title: capital(NAME), words: `Beat ${name}, who keeps the castle`, have: 0, need: 1 };
    audio.play('warcry', 0.9);
    st.notify(`${name} comes out over the bridge: "This is as far as you get!"`, true, 'swords');
    return;
  }
  if (!stillFights(on.keeper!)) endCastleSiege('won');
}

/** What can be done at the camp's marker, and at its banner. */
export function castleTargets(st: GameState): SiegeTarget[] {
  if (st.destination !== CEDRIC_WORLD) return [];
  const on = castleSiege.on, of = (id: string, label: string, actionable = true, duration = SIEGE_HOLD): Target => ({ id: `castle:${id}`, kind: 'siege', duration, actionable, label });
  const at = ({ x, y, z }: { x: number; y: number; z: number }, up: number, t: Target): SiegeTarget => ({ x, z, y: y + up, t, range: 3 });
  if (!on && st.war.castle !== undefined) {
    const here = markerNow();
    return here && isFree(st.settlements[CEDRIC_WORLD]) ? [at(here, 0.9, of('gold', 'Collect what the castle has earned', true, 0))] : [];
  }
  if (!on) {
    const here = isAsked(st) ? markerNow() : null;
    return here ? [at(here, 0.9, of('raise', 'Set up a siege camp in front of the Rival Castle'))] : [];
  }
  const next = on.stage === 'camp' ? setUpOffer(st, CEDRIC_WORLD, FRONT_OF, on.camp, 'You have no more engines at home to set up') : null;
  return [
    at(on.banner, 1.2, of('strike', 'Take down the siege camp and end the siege')),
    ...(next ? [at(on.camp, 0.9, of('deploy', next.label, next.actionable, next.duration))] : []),
  ];
}
/** performAction's part in it, by the target's id */
export function castleAct(id: string): void {
  if (id === 'castle:raise') raiseCastleCamp();
  else if (id === 'castle:gold') useGameStore.getState().collectSettlementYield(CEDRIC_WORLD);
  else if (id === 'castle:strike') endCastleSiege('abandoned');
  else if (id === 'castle:deploy' && castleSiege.on) deployFrom(useGameStore.getState(), CEDRIC_WORLD, FRONT_OF, castleSiege.on.camp);
}

/** what is said at the top of the view while the gate holds; after that the card says who is to be beaten */
export function castleWords(world: string | null): AssaultWords | null {
  if (castleSiegeAt(world)?.stage !== 'camp') return null;
  const share = doorLeft() / DOOR;
  return { title: 'Break down the gate', words: `The Rival Castle: ${Math.ceil(share * 100)}% of its gate is left`, share };
}

exposeDebug('__kkcastle', { state: castleSiege, raise: raiseCastleCamp, gate: () => { castleSiege.door = { left: 0, day: worldEnv.dayCount }; }, end: endCastleSiege });
