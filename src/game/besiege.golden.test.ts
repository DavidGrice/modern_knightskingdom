import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { combatState, damagePlayer, useEnemyStore } from '@/game/combat';
import { worldEnv } from './env';
import { playerState } from './playerState';
import { useGameStore } from './store/gameStore';
import { CAMP_FIRE, HIDEOUT_AT } from './data/hideouts';
import { STRONGHOLD_GATE } from './data/stronghold';
import { campPoint, strongholdSite } from './strongholds';
import { siteById, siteSocketWorld, siteGate, type SocketSite } from './sites/sites';
import { hideoutGuardDirector } from './directors/campGuards';
import { hideoutGuardAt, resetDirectors } from './directors/state';
import { assaultPhase, assaultState } from './assault';
import { BURN_SECONDS } from './hideoutCamp';
import { setAlight, stormHideout, stormable, tickHideoutAssault, torchParts } from './hideoutAssault';
import { burst, detonate, ramCheck } from './siege';
import { landing } from './strongholdSiege';
import { EAST } from './facing';
import { shotAt } from '@/testing/siege';
import type { CharacterConfig, PlacedBuilding } from './types';
import { gameClock } from './clock';

// G-16b (wave 78.2) · the goldens, written and run on the base (ad78b6d) before the siege was built: what a ball, a
// charge and a ram do to a band's stronghold, what a dawn does to its battering, the storm begun at its waves, kill
// credit by who fired, a ball's reach, a free copy's refund and a gold spend's lifetime tally — each as the game did it
// then. Where this wave changed one on purpose, the test says so beside it.

const HERO: CharacterConfig = { name: 'Golden', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
const LANCES = HIDEOUT_AT['template-06'];
const D = LANCES.destination;
const FIRE = campPoint(LANCES, CAMP_FIRE);
let notes: string[] = [];
let now = 700_000;

beforeEach(() => {
  vi.spyOn(gameClock, 'now').mockImplementation(() => now);
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playVoice').mockImplementation((() => undefined) as never);
  game().newGame(HERO);
  notes = [];
  useGameStore.setState({ notify: (m: string) => { notes.push(m); }, nodes: [] } as never);
  useEnemyStore.setState({ enemies: [] });
  resetDirectors();
  worldEnv.dayCount = 10;
  worldEnv.time = 0.5;
  combatState.iframeUntil = 0;
  now += 10_000;
});
const wasPlayer = { ...playerState };
afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(playerState, wasPlayer);
  assaultState.on = null;
  resetDirectors();
});

/** the Broken Lances at `n`, found, their growth just counted — and their stronghold standing as `n` raises it */
function fortress(n: number) {
  useGameStore.setState({
    hideouts: game().hideouts.map((h) => ({ ...h, strength: h.destination === D ? n : 0, scouted: true, lastGrowthDay: worldEnv.dayCount })),
    sites: [strongholdSite(LANCES, n)],
  });
}
const fort = () => siteById(game(), LANCES.id)!;
const lances = () => game().hideouts.find((h) => h.destination === D)!;
const gateAt = () => siteSocketWorld(fort(), STRONGHOLD_GATE)!;
const ball = (x: number, z: number, byPlayer = true) => shotAt(x, z, { pos: { x, y: LANCES.groundY, z }, byPlayer, world: D });
/** the band's men as its director keeps them, the player at its ground */
const guards = () => hideoutGuardDirector(game(), useEnemyStore.getState().enemies, useEnemyStore.getState().spawn, { current: 0 }, hideoutGuardAt);
const standing = () => useEnemyStore.getState().enemies.filter((e) => e.world === D && e.mob.state !== 'dying');
/** the gate's piece as the record holds it: part, built, hp, ruined, open */
const gateRecord = (s: SocketSite = fort()) =>
  [s.parts.gate, s.built.gate, s.hp?.gate, s.ruined?.gate, s.gateOpen?.gate];
function homeKeep() {
  game().addItems({ stone: 400, plank: 100, wood: 100, iron_bar: 10 });
  useGameStore.setState({ unlocks: [...game().unlocks, 'keep', 'mining'] });
  expect(game().placeBuilding('keep', 0, 0, 0)).toBe(true);
  game().raiseKeepPart('n', 'wall_crenel');
  game().workKeepPart('n', 1);
}

describe('golden: a band\'s stronghold under the engines', () => {
  it('two balls at its gate ruin the gatehouse (36 → 18 → ruins), and s1, s3 and the home keep are untouched', () => {
    // CHANGED on purpose by wave 78.2: a band's stronghold takes a siege (siteMaxHp x12: 432) — the base read
    // ['gatehouse', 1, 18, …] after the first ball and the ruin after the second
    homeKeep();
    fortress(4);
    const g = gateAt();
    burst(ball(g.x, g.z));
    expect(gateRecord()).toEqual(['gatehouse', 1, 432 - 18, undefined, false]);
    for (let i = 1; i < 23; i++) burst(ball(g.x, g.z));
    expect(gateRecord()).toEqual(['gatehouse', 1, 18, undefined, false]);
    burst(ball(g.x, g.z));
    expect(gateRecord()).toEqual(['gatehouse', 0, undefined, true, false]);
    expect(notes.at(-1)).toBe('The Gatehouse was knocked down by a shot and is a ruin now.');
    expect([fort().hp?.s1, fort().hp?.s3, fort().built.s1, fort().built.s3]).toEqual([undefined, undefined, 1, 1]);
    expect(game().keep!.hp).toBeUndefined();
  });

  it('one charge at its gate ruins the gatehouse outright', () => {
    // CHANGED on purpose by wave 78.2 (the same x12): the base read ['gatehouse', 0, undefined, true, false]
    fortress(4);
    const g = gateAt();
    const charge = { id: 'pc', type: 'l394101', x: g.x, z: g.z, rot: 0, built: 1, world: D } as PlacedBuilding;
    useGameStore.setState({ buildings: [charge], destination: D });
    detonate(charge);
    expect(gateRecord()).toEqual(['gatehouse', 1, 432 - 45, undefined, false]);
  });

  it('a placed ram bursts the shut gatehouse open at once, standing, whatever its HP', () => {
    // CHANGED on purpose by wave 78.2: at a band's stronghold a ram batters the gate, and bursts it only once it is low
    fortress(4);
    const g = gateAt();
    const ram = { id: 'ram1', type: 'warcart', x: g.x, z: g.z, rot: 0, built: 1, world: D } as PlacedBuilding;
    useGameStore.setState({ buildings: [ram], destination: D });
    ramCheck('ram1', { x: g.x, y: fort().y, z: g.z, yaw: 0, long: 1.2 });
    // the base read ['gatehouse', 1, undefined, undefined, true] and 'The ram bursts the gatehouse open!'
    expect(gateRecord()).toEqual(['gatehouse', 1, 432 - 12, undefined, false]);
    expect(notes).toEqual([]);
  });
});

describe('golden: the dawn and the storm', () => {
  it('a dawn mends a battered and ruined stronghold of 3+ and shuts its gate — with an assault on at the player\'s destination', () => {
    // CHANGED on purpose by wave 78.2: the dawn holds the stronghold of the band he is storming where he stands
    fortress(4);
    useGameStore.setState({ destination: D });
    Object.assign(playerState, { x: FIRE.x + 5, z: FIRE.z });
    expect(stormHideout(D, 'waves')).toBe(true);
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 20, 'was blasted');
    game().damageSitePart(LANCES.id, 's1', 999, 'was blasted');
    game().toggleSiteGate(LANCES.id, STRONGHOLD_GATE);
    expect(siteGate(fort(), STRONGHOLD_GATE)).toBe('open');
    game().turnHideouts(11);
    // the base read ['gatehouse', 1, undefined, undefined, false] and s1 standing again, unruined
    expect(gateRecord()).toEqual(['gatehouse', 1, 432 - 20, undefined, true]);
    expect([fort().built.s1, fort().ruined]).toEqual([0, { s1: true }]);
  });

  it('a knock-out mid-assault: its own dawn holds the band\'s growth and mends its walls', () => {
    fortress(4);
    useGameStore.setState({ destination: D, hideouts: game().hideouts.map((h) => ({ ...h, lastGrowthDay: 0 })) });
    Object.assign(playerState, { x: FIRE.x + 5, z: FIRE.z });
    expect(stormHideout(D, 'waves')).toBe(true);
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 999, 'was blasted');
    const day = worldEnv.dayCount;
    damagePlayer(9999);
    expect([worldEnv.dayCount, game().destination, lances().strength]).toEqual([day + 1, null, 4]);
    expect(gateRecord()).toEqual(['gatehouse', 1, undefined, undefined, false]);
  });

  it('stormable: a stronghold through its gap at 3 or its ruined gate — not behind a shut gate, at 4 or at 2 (the base: none from 3)', () => {
    // CHANGED on purpose by wave 78.2: a stronghold with a way in (the gap at 3, a ruined or open gate) is stormed as a
    // camp is; the shut gate still refuses
    // the base read null for all four
    useGameStore.setState({ destination: D });
    fortress(3);
    expect(stormable(game())).toBe(LANCES);
    fortress(4);
    expect(stormable(game())).toBeNull();
    game().damageSitePart(LANCES.id, STRONGHOLD_GATE, 9999);
    expect(stormable(game())).toBe(LANCES);
    fortress(4);
    useGameStore.setState({ hideouts: game().hideouts.map((h) => (h.destination === D ? { ...h, strength: 2 } : h)) });
    expect(stormable(game())).toBeNull();
  });

  it('stormHideout(dest, \'waves\') at 4 starts at the waves, of 3, 4 and 4; won, the wall crossbowmen go too (the base: four of three, and they stood on)', () => {
    // CHANGED on purpose by wave 78.2: won, every man of the band still at its ground throws down his arms and goes
    fortress(4);
    useGameStore.setState({ destination: D });
    Object.assign(playerState, { x: FIRE.x + 5, z: FIRE.z });
    guards();
    const posted = () => standing().filter((e) => e.mob.postSocket).map((e) => e.mob.postSocket).sort();
    expect(posted()).toEqual(['s1', 's3']);
    expect(stormHideout(D, 'waves')).toBe(true);
    expect(assaultPhase()).toBe('waves');
    // the base: [3, 3, 3, 3], "Storm the Broken Lances' camp!"
    expect((assaultState.on!.phases[1] as unknown as { sizes: number[] }).sizes).toEqual([3, 4, 4]);
    expect(notes.at(-1)).toBe("Attack the Broken Lances' stronghold!");
    const waveMen = () => (assaultState.on?.phases[1] as unknown as { run: { men: number[] } } | undefined)?.run.men ?? [];
    for (let s = 0; s < 2000 && assaultPhase() === 'waves'; s++) {
      for (const e of useEnemyStore.getState().enemies) if (waveMen().includes(e.id)) e.mob.state = 'dying';
      tickHideoutAssault(0.1);
    }
    expect(assaultPhase()).toBe('torch');
    for (const p of torchParts(D)) setAlight(p.id);
    for (let i = 0; i < (BURN_SECONDS + 0.2) * 10; i++) tickHideoutAssault(0.1);
    expect([assaultPhase(), lances().strength]).toEqual([null, 0]);
    // the base: the crossbowmen on s1 and s3 and the two at the gate still standing (4)
    expect(posted()).toEqual([]);
    expect(standing().length).toBe(0);
    expect(notes.at(-1)).toBe('The last of them drop their weapons and run.');
  });
});

describe('golden: what a blast pays, how far a ball flies, and what the purse keeps', () => {
  it('a royal felled by the player\'s ball pays 40+5, by an engine\'s own 30+5; a bandit 30+5 either way', () => {
    const paid = (kind: 'royal' | 'bandit', byPlayer: boolean) => {
      useEnemyStore.setState({ enemies: [] });
      useEnemyStore.getState().spawn(kind, FIRE.x, FIRE.z, false, undefined, false, false, 1, false, D);
      useEnemyStore.getState().enemies[0].hp = 1;
      useGameStore.setState({ xp: { ...game().xp, combat: 0 } } as never);
      burst(ball(FIRE.x, FIRE.z, byPlayer));
      return game().xp.combat;
    };
    expect([paid('royal', true), paid('royal', false), paid('bandit', true), paid('bandit', false)]).toEqual([45, 35, 35, 35]);
  });

  it('what an engine throws bursts 16.8 m out on level ground, in however many frames it gets there', () => {
    // CHANGED on purpose since: the base had one ball for every engine, from (1.2, 1.1, 0) at (17, 4.5, 0) under 12 m/s²,
    // which burst 16.78 m out stepped at 1/60 s and 16.5 m at 1/20 s. Now each throws what it has the way it does
    // (engines.ts), on the spot its crew aims at; it bursts on the first frame that finds it on the ground
    for (const [type, pace] of [['cannon', 30], ['oc6096-4', 17]] as const) {
      for (const dt of [1 / 60, 1 / 20]) {
        const past = landing(type, { x: 0, y: 0, z: 0 }, EAST, () => 0, dt)!.x - 16.8;
        expect([type, dt, past > -0.01, past < pace * dt]).toEqual([type, dt, true, true]);
      }
    }
  });

  it('a piece stood free (standPieces) and taken down gives back half its bill', () => {
    game().standPieces(D, [{ type: 'cannon', x: FIRE.x, z: FIRE.z + 40, y: LANCES.groundY, rot: 0 }]);
    const b = game().buildings.at(-1)!;
    const inv = { ...game().inventory };
    game().removeBuilding(b.id);
    expect([(game().inventory.stone ?? 0) - (inv.stone ?? 0), (game().inventory.iron_bar ?? 0) - (inv.iron_bar ?? 0)]).toEqual([3, 1]);
  });

  // (this one pinned a fault, and was changed as that was mended: it took off what had been paid)
  it('gold spent through addItems leaves the lifetime gold tally (Golden Fortune\'s) as it is', () => {
    game().addItems({ gold: 100 }, 'grant');
    const lifetime = game().stats.goldEarnedLifetime;
    game().addItems({ gold: -60 });
    expect([game().inventory.gold, game().stats.goldEarnedLifetime]).toEqual([40, lifetime]);
  });
});
