// The homestead's defences that work by themselves: whom its engines take on, when they loose, and when a charge goes off.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { wrapAngle } from '@/lib/math';

/** (the lab's word on which piece blows up comes with the game's files) */
vi.mock('./data/labCapabilities', async (original) => ({
  ...(await original<object>()), labIsExplosive: (asset?: string) => asset === 'l248901',
}));

import { gameClock } from './clock';
import { useEnemyStore, type EnemyData, type EnemyKind } from './combat';
import { crewState } from './crew';
import { BUILDABLES } from './data/buildables';
import { engineOf } from './data/engines';
import { tickEmplacements } from './emplacements';
import { engineAtWork } from './engines';
import { markFoes } from './markedFoes';
import { SOUTH, yawTo } from './facing';
import { useSiegeStore } from './siege';
import { useGameStore } from './store/gameStore';
import { runSessionResetHooks } from './store/sessionHooks';
import type { CharacterConfig, PlacedBuilding } from './types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const CATAPULT = 'oc6096-4', CHARGE = BUILDABLES.find(({ model }) => model?.includes('l248901'))!.id, DT = 1 / 30;
const game = () => useGameStore.getState();
const shots = () => useSiegeStore.getState().shots;
const piece = (id: string, type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...over });
const build = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings, buildingHp: {} });
/** a raider who stands still at (x, z) */
function raider(x: number, z: number, kind: EnemyKind = 'bandit', world: string | null = null): EnemyData {
  useEnemyStore.getState().spawn(kind, x, z, world === null, undefined, false, false, 1, false, world);
  return useEnemyStore.getState().enemies.at(-1)!;
}
const comesTo = ({ mob }: EnemyData, x: number, z: number) => Object.assign(mob, { x, z });
/** seconds of the game, in which nothing that is let go comes down */
function pass(seconds: number, each: () => void = () => {}): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    gameClock.advance(DT);
    tickEmplacements(DT);
    each();
  }
}
/** how far the engine `id` is from pointing at him, in radians; nothing, if nobody works it */
const off = (id: string, { mob }: EnemyData) => { const e = engineAtWork(id); return e && Math.abs(wrapAngle(yawTo(e, mob) - e.yaw)); };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  runSessionResetHooks();
  game().newGame(HERO);
  useGameStore.setState({ notify: () => {}, nodes: [], destination: null, inventory: { stone: 50 } } as never);
  useEnemyStore.getState().clear();
});
afterEach(() => {
  runSessionResetHooks();
  useEnemyStore.getState().clear();
  vi.restoreAllMocks();
});

describe("the homestead's engines", () => {
  it('come round to a raider in their range, loose at him once they point there, and again every 4.2 seconds; a stone each time', () => {
    build(piece('c1', CATAPULT, 0, 0)); // (it looks south as it stands)
    const foe = raider(0, -15), at: number[] = [], began = gameClock.now();
    pass(12, () => { if (shots().length > at.length) at.push((gameClock.now() - began) / 1000); });
    expect(at).toEqual([expect.closeTo(Math.PI / 1.6, 0), expect.closeTo(at[0] + 4.2, 1), expect.closeTo(at[0] + 8.4, 1)]);
    expect([game().inventory.stone, off('c1', foe)! < 0.02]).toEqual([47, true]);
    // none of them is the player's, whose kills pay more; and they are thrown his way
    for (const { byPlayer, world, vel } of shots()) expect([byPlayer, world, vel.z < -8, Math.abs(vel.x) < 1]).toEqual([false, null, true, true]);
    // with no stone left they stay turned on him, and loose the next one there is
    useGameStore.setState({ inventory: { stone: 0 } });
    pass(6);
    expect([shots().length, off('c1', foe)! < 0.02]).toEqual([3, true]);
    useGameStore.setState({ inventory: { stone: 1 } });
    pass(0.1);
    expect([shots().length, game().inventory.stone ?? 0]).toEqual([4, 0]);
  });

  it('are every kind of engine there is, but what is not finished, stands in another world, or is none', () => {
    const engines = BUILDABLES.filter(({ id }) => engineOf(id)).map(({ id }, i) => piece(`e_${id}`, id, i * 3 - 24, 0));
    build(...engines, piece('begun', CATAPULT, 0, 8, { built: 0.6 }), piece('away', CATAPULT, 0, 12, { world: 'template-08' }), piece('wall', 'stonewall', 0, 16));
    raider(0, -12);
    pass(4);
    expect(shots().map(({ load: { type } }) => type).sort()).toEqual(engines.filter(({ x }) => Math.hypot(x, 12) < 26).map(({ type }) => type).sort());
    expect(shots().length).toBeGreaterThan(14);
    expect(['begun', 'away', 'wall'].map(engineAtWork)).toEqual([undefined, undefined, undefined]);
  });

  it('take the nearest, whoever that is by now; and nobody who is too far off, down, elsewhere, or Storm', () => {
    build(piece('c1', CATAPULT, 0, 0));
    const [one, other] = [raider(14, 0), raider(0, 18)];
    raider(-5, 0, 'storm');
    raider(0, -5, 'bandit', 'template-08');
    raider(-4, -4).mob.state = 'dying';
    pass(2);
    expect(off('c1', one)).toBeLessThan(0.02);
    comesTo(other, 0, 10);
    pass(2);
    expect(off('c1', other)).toBeLessThan(0.02);
    other.mob.state = 'dying'; // (struck down: they are off him at once, and on the next at their next look round)
    pass(2);
    expect(off('c1', one)).toBeLessThan(0.02);
    const loosed = shots().length;
    comesTo(one, 26.1, 0);
    pass(6);
    expect([shots().length - loosed, engineAtWork('c1')]).toEqual([0, undefined]); // and it stands again as it did
    comesTo(one, 25.9, 0);
    pass(6);
    expect(shots().length).toBeGreaterThan(loosed);
  });

  it('take on whom the player has marked before the nearest, if they are in range', () => {
    build(piece('c1', CATAPULT, 0, 0));
    const near = raider(0, 10), marked = raider(-20, 0), beyond = raider(30, 0);
    markFoes([marked, beyond].map(({ id }) => ({ id, far: 0 })), beyond.id);
    pass(3);
    expect(off('c1', marked)! < 0.02).toBe(true);
    marked.mob.state = 'dying';
    pass(3);
    expect(off('c1', near)! < 0.02).toBe(true);
  });

  it('see at once who has just come', () => {
    build(piece('c1', CATAPULT, 0, 0));
    pass(0.1); // (nobody, a moment ago)
    raider(0, 15);
    pass(DT);
    expect(engineAtWork('c1')).toBeDefined();
  });

  it('leave the one the player crews to the player', () => {
    build(piece('c1', CATAPULT, 0, 0), piece('c2', CATAPULT, 5, 0));
    crewState.engineId = 'c1';
    raider(0, 15);
    pass(3);
    expect([engineAtWork('c1'), shots().length]).toEqual([undefined, 1]);
    crewState.engineId = null;
    pass(3);
    expect(shots().length).toBe(3);
  });

  it('start afresh in another session', () => {
    for (let session = 0; session < 2; session++) { // (the other's has the same id)
      build(piece('c1', CATAPULT, 0, 0));
      raider(0, 15); // (it looks his way already)
      pass(0.1);
      expect(shots().length).toBe(1);
      expect(engineAtWork('c1')!.yaw).toBeCloseTo(SOUTH, 1);
      runSessionResetHooks();
      expect([shots().length, engineAtWork('c1')]).toEqual([0, undefined]);
    }
  });
});

describe('a charge', () => {
  const up = () => game().buildings.map(({ id }) => id);

  it('goes off under the first raider who comes near it, and is gone', () => {
    build(piece('p1', CHARGE, 0, 0), piece('p2', CHARGE, 40, 0), piece('p3', CHARGE, 0, 0, { world: 'template-08' }), piece('p4', CHARGE, 0.5, 0, { built: 0.5 }));
    const foe = raider(0, 3.4), storm = raider(39, 0, 'storm');
    const { hp } = foe;
    pass(1);
    expect(up()).toEqual(['p1', 'p2', 'p3', 'p4']);
    comesTo(foe, 0, 3);
    pass(0.3);
    expect([foe.hp < hp || foe.mob.state === 'dying', up().includes('p1')]).toEqual([true, false]);
    expect([up().includes('p2'), up().includes('p3'), storm.hp]).toEqual([true, true, storm.maxHp]);
  });

  it('may take an engine with it, which then looses no more', () => {
    build(piece('p1', CHARGE, 0, 0), piece('c1', CATAPULT, 0, -4), piece('c2', CATAPULT, 0, -12));
    useGameStore.setState({ buildingHp: { c1: 1 } });
    const foe = raider(0, 3), tough = raider(0, 14);
    Object.assign(foe, { hp: 500, maxHp: 500 });
    pass(0.1);
    expect([up(), engineAtWork('c1')]).toEqual([['c2'], undefined]);
    pass(1);
    expect(shots().map(({ load, pos }) => [load.type, pos.z < -8])).toEqual([[CATAPULT, true]]);
    expect(tough.mob.state).not.toBe('dying');
  });
});
