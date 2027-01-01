import { beforeEach, describe, expect, it } from 'vitest';
import { BUILD_REGION, plotSquare } from './data/buildables/region';
import { villagerHomeSpot } from './data/villagers';
import { POND } from './data/world';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { worldEnv } from './env';
import { yawTo } from './facing';
import { navBlocked, rebuildNav } from './navgrid';
import { roomFor } from './solidGeometry';
import { solidsToOwnPeople } from './solids';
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
  rebuildNav();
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

describe('a wall across their way', () => {
  /** a ring of wall round the door, 16 m wide, with `way` in the middle of its south side: a gate that is shut, or more wall */
  function shutIn(v: Villager, way: 'gate' | 'wall'): void {
    const home = homeOf(v), ring: PlacedBuilding[] = [], x = Math.round(home.x), z = Math.round(home.z);
    const side = (id: string, dx: number, dz: number, rot: 0 | 1) => ring.push({ ...piece(id, 'wall', x + dx, z + dz), rot });
    for (let a = -7; a <= 7; a += 2) { side(`n${a}`, a, -8, 0); side(`w${a}`, -8, a, 1); side(`e${a}`, 8, a, 1); if (Math.abs(a) > 2) side(`s${a}`, a, 8, 0); }
    if (way === 'gate') ring.push(piece('way', 'gate', x, z + 8)); else for (const a of [-1, 1]) side(`s${a}`, a, 8, 0);
    useGameStore.setState({ buildings: ring, gateOpen: {}, nodes: [tree('t1', x, z - 16)] });
    rebuildNav();
  }

  it('is gone round by the gate, which they open', () => {
    const v = somebody('lumberjack');
    shutIn(v, 'gate');
    const home = homeOf(v), solids = solidsToOwnPeople(null)();
    let inStone = 0, out = false;
    const { w } = live(v, 75, undefined, (at) => {
      if (!roomFor(solids, [], at.x, at.z, { r: 0.3, low: 0.6, high: 1.7 })) inStone++;
      if (at.z > home.z + 9) out = true;
    });
    expect([inStone, out]).toEqual([0, true]);
    expect(apart(w, { x: Math.round(home.x), z: Math.round(home.z) - 16 })).toBeLessThan(1.8);
  });

  it('is waited at before they are let through to their work, and never gone through for a stroll', () => {
    const v = somebody('lumberjack'), idle = somebody('idle');
    shutIn(v, 'wall');
    const home = homeOf(v), isOut = ({ x, z }: Spot) => Math.max(Math.abs(x - home.x), Math.abs(z - home.z)) > 9;
    let first = Infinity, t = 0, stood = 0, last: Spot | null = null;
    live(v, 40, undefined, (at) => {
      t += 1 / 30;
      if (last && apart(last, at) < 1e-6 && first === Infinity) stood += 1 / 30;
      if (isOut(at)) first = Math.min(first, t);
      last = { x: at.x, z: at.z };
    });
    expect(first).toBeLessThan(40);
    expect(stood).toBeGreaterThan(2.9);
    let strayed = 0;
    live(idle, 240, newWalker(idle, home), (at) => { if (isOut(at)) strayed++; });
    expect(strayed).toBe(0);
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

describe('the evening', () => {
  const EVENING = 20.5 / 24;
  const TRADES: VillagerJob[] = ['lumberjack', 'farmer', 'merchant', 'builder', 'idle', 'miner'];

  it('begins when the work is done: whoever has a trade leaves it for the fire', () => {
    useGameStore.setState({
      nodes: [tree('t1', 12, -8)],
      buildings: [piece('f1', 'campfire', -7, 7), piece('p1', 'farmplot', 12, 6), piece('s1', 'market_stall', 8, -12), piece('w1', 'fence', 16, 2, undefined, 0.2)],
    });
    trip(0.2);
    for (const [job, at] of [['lumberjack', { x: 12, z: -8 }], ['farmer', { x: 12, z: 6 }], ['merchant', { x: 8, z: -12 }], ['builder', { x: 16, z: 2 }]] as const) {
      const v = somebody(job);
      worldEnv.time = 19.9 / 24;
      const { w } = live(v, 40);
      expect([job, apart(w, at) < 1.9]).toEqual([job, true]);
      worldEnv.time = EVENING;
      const { clip } = live(v, 60, w);
      expect([job, apart(w, { x: -7, z: 7 }) < 2.4, clip]).toEqual([job, true, 'anim_r_restpose']);
    }
  });

  it('finds everybody in a place of their own round the fire, clear of it and of what stands about, and looking at it', () => {
    for (const world of [undefined, RUINS]) {
      const [x, z] = world ? [RX + 4, RZ + 4] : [6, 6];
      const folk = TRADES.map((job, i): Villager => ({ id: `v${i}`, name: `V${i}`, job, world }));
      // (a guard has no place there, and a barrel stands in one)
      useGameStore.setState({ villagers: [{ id: 'g1', name: 'Gil', job: 'defender' }, ...folk], buildings: [piece('f1', 'campfire', x, z, world), piece('b1', 'barrel', x + 2, z, world)] });
      worldEnv.time = EVENING;
      const at = folk.map((v) => live(v, 60).w);
      for (const [i, w] of at.entries()) {
        const ring = apart(w, { x, z });
        expect([world, i, ring > 1.3, ring < 2.4, apart(w, { x: x + 2, z }) > 0.7]).toEqual([world, i, true, true, true]);
        expect(Math.cos(w.yaw - yawTo(w, { x, z }))).toBeGreaterThan(0.95);
        for (const other of at.slice(0, i)) expect(apart(w, other)).toBeGreaterThan(0.8);
      }
    }
  });

  it('is a stroll about home where there is no fire', () => {
    const v = somebody('lumberjack'), home = homeOf(v);
    useGameStore.setState({ nodes: [tree('t1', home.x + 25, home.z)] });
    worldEnv.time = EVENING;
    live(v, 90, undefined, (w) => { expect(apart(w, home)).toBeLessThan(14.1); });
  });
});

describe('with nothing else to do', () => {
  it('nobody strolls onto a table or into a house, where no way leads', () => {
    const v = somebody('lumberjack'), home = homeOf(v), goals = new Set<string>();
    worldEnv.time = 0.6;
    useGameStore.setState({ buildings: [-9, -3, 3, 9].flatMap((x) => [-9, -3, 3, 9].map((z) => piece(`t${x} ${z}`, z > 0 ? 'long_table' : 'storehouse', home.x + x, home.z + z, undefined, 1))) });
    rebuildNav();
    const w = newWalker(v, home), first = `${w.tx} ${w.tz}`;
    for (let i = 0; i < 400; i++) { // (there already, and rested)
      Object.assign(w, { x: w.tx, z: w.tz, pause: 0 });
      routine(v, w, home, 1 / 30);
      if (`${w.tx} ${w.tz}` !== first) goals.add(`${w.tx} ${w.tz}`);
    }
    expect(goals.size).toBeGreaterThan(50);
    for (const goal of goals) {
      const [x, z] = goal.split(' ').map(Number);
      expect(navBlocked(x, z), goal).toBe(false);
    }
  });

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
