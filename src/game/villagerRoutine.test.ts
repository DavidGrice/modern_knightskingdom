import { beforeEach, describe, expect, it } from 'vitest';
import { BUILD_REGION, plotSquare } from './data/buildables/region';
import { villagerHomeSpot } from './data/villagers';
import { POND } from './data/world';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { worldEnv } from './env';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding, ResourceNodeState, Villager, VillagerJob } from './types';
import { arriveByRoad, registerVillagerMob, villagerMobs } from './villagerMobs';
import { newWalker, routine, type Walker } from './villagerRoutine';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const RUINS = 'template-08';
const { x: RX, z: RZ } = WORLD_DESTINATION_BY_ID[RUINS].origin;
const CLAIMS = { [RUINS]: { x: RX, z: RZ, groundY: 2 } };
const NOON = 0.5;

type Spot = { x: number; z: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const somebody = (job: VillagerJob, world?: string): Villager => ({ id: 'v1', name: 'Wat', job, world });
const homeOf = (v: Villager) => villagerHomeSpot(v.id, v.world, CLAIMS);
const piece = (id: string, type: string, x: number, z: number, world?: string, built?: number): PlacedBuilding => ({ id, type, x, z, rot: 0, world, built });
const tree = (id: string, x: number, z: number, world?: string): ResourceNodeState => ({ id, kind: 'tree', x, z, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: 0, world });

/** `seconds` of a villager's own routine, drawn as Villagers.tsx does: where it has them, and what they look like at the end */
function live(v: Villager, seconds: number, w: Walker = newWalker(v, homeOf(v)), each?: (w: Walker) => void) {
  let clip: string | null = null;
  for (let t = 0; t < seconds; t += 1 / 30) {
    clip = routine(v, w, homeOf(v), 1 / 30) ?? clip;
    Object.assign(registerVillagerMob(v.id, w.x, w.z), { x: w.x, z: w.z });
    each?.(w);
  }
  return { w, clip };
}
/** how far along the trip that pays them they are, 0 to 1 (data/trips.ts) */
const trip = (done: number) => useGameStore.setState({ villagerProgress: { v1: done < 0.7 ? 1e6 : 0 } });

beforeEach(() => {
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ claimedWorlds: CLAIMS, nodes: [], buildings: [] });
  worldEnv.time = NOON;
});

describe('a newcomer', () => {
  it('comes up the road to the door before anything else, and then takes up the trade', () => {
    const v = somebody('lumberjack');
    useGameStore.setState({ nodes: [tree('t1', 10, -4)] });
    arriveByRoad(v.id, 0, 60);
    const { w } = live(v, 1);
    expect(w.z).toBeGreaterThan(55); // set down on the road, wherever the walker was made
    let nearest = Infinity;
    live(v, 90, w, () => { if (villagerMobs.v1.arriving) nearest = Math.min(nearest, apart(w, homeOf(v))); });
    expect(nearest).toBeLessThan(1.25); // (at the door before they turn to the tree)
    expect([villagerMobs.v1.arriving, apart(w, { x: 10, z: -4 }) < 1.8]).toEqual([false, true]);
  });
});

describe('a trade', () => {
  it('goes out to the nearest of what it needs, and home with the load', () => {
    const v = somebody('lumberjack'), home = homeOf(v);
    const near = { x: home.x + 9, z: home.z }, far = { x: home.x - 25, z: home.z };
    useGameStore.setState({ nodes: [tree('far', far.x, far.z), tree('near', near.x, near.z), { ...tree('felled', home.x + 2, home.z), respawnAt: 99 }] });
    trip(0.2);
    const out = live(v, 20);
    expect([apart(out.w, near) < 1.8, out.clip]).toEqual([true, 'anim_g_swordswish']);

    // the load goes to the stores; with none, to the middle of the place
    trip(0.9);
    const back = live(v, 40, out.w);
    expect([apart(back.w, { x: 0, z: 0 }) < 1.8, back.clip]).toEqual([true, 'anim_r_restpose']);
    useGameStore.setState({ buildings: [piece('s1', 'stockpile', -14, 8)] });
    expect(apart(live(v, 40, back.w).w, { x: -14, z: 8 })).toBeLessThan(1.8);
  });

  it("is plied where they live: a settler's bed, stall, tree and stores are the settlement's, whatever stands at the homestead", () => {
    const at = { x: RX + 6, z: RZ - 5 }, store = { x: RX - 8, z: RZ + 6 };
    const homestead = [piece('h1', 'farmplot', 12, 3), piece('h2', 'market_stall', -9, 5), piece('h3', 'stockpile', 2, 2)];
    for (const [job, type] of [['farmer', 'farmplot'], ['merchant', 'market_stall']] as const) {
      const v = somebody(job, RUINS);
      useGameStore.setState({ buildings: [...homestead, piece('r1', type, at.x, at.z, RUINS), piece('r2', 'stockpile', store.x, store.z, RUINS)] });
      trip(0.2);
      const { w } = live(v, 30);
      expect([job, apart(w, at) < 1.8]).toEqual([job, true]);
      trip(0.9);
      expect([job, apart(live(v, 30, w).w, job === 'merchant' ? at : store) < 1.8]).toEqual([job, true]); // (a merchant keeps the stall)
    }
    const v = somebody('lumberjack', RUINS);
    useGameStore.setState({ nodes: [tree('home', 1, 1), tree('ruins', RX + 9, RZ + 3, RUINS)] });
    trip(0.2);
    expect(apart(live(v, 30).w, { x: RX + 9, z: RZ + 3 })).toBeLessThan(1.8);
  });
});

describe('the builder', () => {
  it('goes to the first piece that waits where they live, in working hours', () => {
    const v = somebody('builder', RUINS);
    const waiting = { x: RX + 7, z: RZ + 7 };
    useGameStore.setState({ buildings: [piece('h1', 'fence', 10, 10, undefined, 0.2), piece('r1', 'fence', RX - 9, RZ, RUINS), piece('r2', 'fence', waiting.x, waiting.z, RUINS, 0.4)] });
    const { w, clip } = live(v, 30);
    expect([apart(w, waiting) < 1.9, clip]).toEqual([true, 'anim_g_swordswish']);
    worldEnv.time = 0.95;
    let left = false;
    live(v, 60, w, () => { left ||= apart(w, waiting) > 3; });
    expect(left).toBe(true);
  });
});

describe('whoever has no trade', () => {
  const pieces = (x: number, z: number, world?: string) => [piece(`s${world}`, 'market_stall', x + 8, z - 6, world), piece(`f${world}`, 'campfire', x - 7, z + 7, world)];

  it('calls at the pond, the stall and the fire at their hours', () => {
    const v = somebody('idle');
    useGameStore.setState({ buildings: pieces(0, 0) });
    worldEnv.time = 0.34;
    const { w } = live(v, 90);
    expect(apart(w, POND)).toBeCloseTo(POND.radius + 1.6, 0);
    worldEnv.time = NOON;
    expect(apart(live(v, 90, w).w, { x: 8, z: -6 })).toBeLessThan(2.4);
    worldEnv.time = 0.8;
    expect(apart(live(v, 60, w).w, { x: -7, z: 7 })).toBeLessThan(2.4);
  });

  it("calls at the settlement's own, where there is no pond to go to", () => {
    const v = somebody('idle', RUINS);
    useGameStore.setState({ buildings: [...pieces(0, 0), ...pieces(RX, RZ, RUINS)] });
    worldEnv.time = 0.34;
    const { w } = live(v, 60);
    expect(apart(w, { x: RX, z: RZ })).toBeLessThan(20);
    worldEnv.time = NOON;
    expect(apart(live(v, 60, w).w, { x: RX + 8, z: RZ - 6 })).toBeLessThan(2.4);
    worldEnv.time = 0.8;
    expect(apart(live(v, 60, w).w, { x: RX - 7, z: RZ + 7 })).toBeLessThan(2.4);
  });
});

describe('with nothing else to do', () => {
  it('everybody strolls about their home, and stays on the land they live on', () => {
    for (const world of [undefined, RUINS]) {
      const land = world ? plotSquare(CLAIMS[RUINS]) : BUILD_REGION;
      for (const job of ['idle', 'lumberjack', 'farmer', 'merchant', 'builder', 'herbalist'] as const) {
        const v = somebody(job, world), home = homeOf(v);
        worldEnv.time = 0.6;
        let farthest = 0;
        live(v, 180, undefined, (w) => {
          farthest = Math.max(farthest, apart(w, home));
          expect([job, world, w.x >= land.minX && w.x <= land.maxX && w.z >= land.minZ && w.z <= land.maxZ]).toEqual([job, world, true]);
        });
        expect([job, world, farthest > 2, farthest < 14.1]).toEqual([job, world, true, true]);
      }
    }
  });
});
