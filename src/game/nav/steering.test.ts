import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findPath, findPathIn, getNavGrid, headFor, navBlocked, navSteer, rebuildNav, setLiveAgents, steerRound } from '../navgrid';
import { makePathStep } from '../enemyAi/movement';
import { useGameStore } from '../store/gameStore';
import { feetAt, stopAtSolids } from '../walking';
import { setWaterworks } from '../waterworks';
import type { NavAgent } from './steering';
import type { Mob, Route } from '../enemyAi/frame';
import type { PlacedBuilding, ResourceNodeState } from '../types';
import { mulberry32 } from '@/lib/rng';
import { plate } from '@/testing/ground';
import { WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { groundYIn, mountGround, unmountGround } from '../ground';

const tree = (id: string, x: number, z: number, extra: Partial<ResourceNodeState> = {}): ResourceNodeState =>
  ({ id, kind: 'tree', x, z, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null, ...extra });
function stand(nodes: ResourceNodeState[]) {
  useGameStore.setState({ buildings: [], nodes });
  rebuildNav();
}
/** how far (cx, cz) is off the line through (x, z) along the unit (nx, nz) */
const offLine = (x: number, z: number, nx: number, nz: number, cx: number, cz: number) =>
  Math.abs(nx * (cz - z) - nz * (cx - x));

beforeEach(() => stand([]));

it('a tree by the end of a bench keeps nobody there: they need not come to the very corner of their way then', () => {
  useGameStore.setState({ buildings: [{ id: 't1', type: 'long_table', x: 11, z: 11, rot: 1, built: 1 }], nodes: [tree('a', 8.41, 8.17, { scale: 1.22 })] });
  rebuildNav();
  const to = { x: 16.83, z: 11.23 }, walker: NavAgent = { x: 5.3, z: 9.2 };
  let seconds = 0;
  for (; seconds < 60 && Math.hypot(to.x - walker.x, to.z - walker.z) > 0.4; seconds += 1 / 30) {
    const { nx, nz } = navSteer(walker, to.x, to.z, 1 / 30);
    walker.x += nx * 1.5 / 30;
    walker.z += nz * 1.5 / 30;
  }
  expect(seconds).toBeLessThan(15);
});

describe('the last bit of a way, to a bed between two others', () => {
  afterEach(() => setWaterworks([]));
  const beds = [6, 9, 12, 15].map((x, i) => ({ id: `b${i}`, type: 'bed', x, z: 20, rot: 0 as const, built: 1 }));
  /** how much longer the way was that they went than the one that they found at first, from 9 m off on all sides to every bed */
  const longest = (planEvery: number) => Math.max(...beds.flatMap(({ x, z }) => Array.from({ length: 24 }, (_, k) => {
    const walker: NavAgent = { x: 10.5 + 9 * Math.cos(k * Math.PI / 12), z: 20 + 9 * Math.sin(k * Math.PI / 12) };
    const way = [{ ...walker }, ...findPath(walker.x, walker.z, x, z)!, { x, z }], long = way.slice(1).reduce((sum, at, i) => sum + Math.hypot(at.x - way[i].x, at.z - way[i].z), 0);
    let gone = 0;
    for (let frame = 0; gone < 2 * long; frame++, gone += 1 / 30) {
      if (frame % planEvery === 0) walker.nav = undefined;
      const { nx, nz, dist } = navSteer(walker, x, z, 1 / 30);
      if (dist < 0.4) break;
      walker.x += nx / 30;
      walker.z += nz / 30;
    }
    return gone / long;
  })));

  it('leads there and not out again, however often they plan their way anew', () => {
    useGameStore.setState({ buildings: beds });
    rebuildNav();
    expect(beds.map(({ x, z }) => navBlocked(x, z))).toEqual([true, true, true, true]);
    for (const planEvery of [1, 4, 17, 33]) expect(longest(planEvery), `every ${planEvery} frames`).toBeLessThan(1.1);
  });

  it('is none where a ditch lies between, though nothing stands there', () => {
    useGameStore.setState({ buildings: [beds[0], { ...beds[0], id: 'c', x: 6, z: 26 }] });
    const from = { x: 6, z: 22.2 }, to = { x: 6, z: 26 };
    rebuildNav();
    const way = () => [navBlocked(from.x, from.z), findPath(from.x, from.z, to.x, to.z)?.length];
    expect(way()).toEqual([true, 0]);
    setWaterworks([{ id: 'w', x: 6, z: 23.9, halfX: 4, halfZ: 0.5, paid: 0 }]);
    rebuildNav();
    expect(way()).toEqual([true, expect.any(Number)]);
    expect(way()[1]).toBeGreaterThan(1);
  });
});

describe('the last bit of a way that something bars', () => {
  const WORLD = 'template-02', { x: X, z: Z } = WORLD_DESTINATION_BY_ID[WORLD].origin;
  afterEach(() => unmountGround());
  const piece = (type: string, x: number, z: number, extra = {}) => ({ id: `${type} ${x} ${z}`, type, x, z, rot: 0 as const, built: 1, ...extra });

  it('is none past a fence that stands lower on a slope, or a palisade that stands higher, where neither is one for the feet of whoever is up or down there', () => {
    mountGround(WORLD, plate(X, 3, Z, 40, 0.45)); // (it rises to the east)
    const row = (type: string, long: number) => [-1, 0, 1].map((i) => piece(type, X, Z + i * long, { rot: 1, world: WORLD }));
    const way = (buildings: PlacedBuilding[], fromX: number, toX: number) => {
      useGameStore.setState({ buildings: buildings.map((b) => ({ ...b, y: groundYIn(WORLD, b.x, b.z) })) });
      const grid = getNavGrid(WORLD);
      grid.recentre(X, Z);
      grid.rebuild();
      expect([grid.isWalkable(fromX, Z), grid.isWalkable(toX, Z)]).toEqual([false, false]);
      return findPathIn(WORLD, fromX, Z, toX, Z)?.length;
    };
    expect(way([...row('fence', 4), piece('barrel', X + 4.4, Z, { world: WORLD })], X - 0.7, X + 4)).toBeGreaterThan(1);
    expect(way([...row('palisade', 4), piece('barrel', X - 4.4, Z, { world: WORLD })], X + 0.7, X - 4.4)).toBeGreaterThan(1);
  });

  it('is none through a gap that is too narrow for whoever is stopped by a wall', () => {
    useGameStore.setState({ buildings: [piece('palisade', -2.35, 20), piece('palisade', 2.35, 20), piece('barrel', 0, 24)] });
    rebuildNav();
    expect([navBlocked(0, 19.4), navBlocked(0, 23.4)]).toEqual([true, true]);
    expect(findPath(0, 19.4, 0, 23.4)!.length).toBeGreaterThan(1);
  });
});

describe('two who walk side by side', () => {
  afterEach(() => {
    setLiveAgents([]);
    vi.restoreAllMocks();
  });
  /** how far off their straight way somebody comes who goes from `a` to `b`, and how high up, while another walks 0.6 m beside
   *  them on the side that `turn` tells: one before whom they give way, and not the other way round */
  const besides = (a: { x: number; z: number }, b: { x: number; z: number }, turn: number) => {
    const walker: NavAgent = { id: 'b', ...a }, other = { id: 'a', position: { x: 0, z: 0 }, region: null }, long = Math.hypot(b.x - a.x, b.z - a.z);
    setLiveAgents([other]);
    let off = 0, high = 0, gone = 0;
    for (; gone < 2 * long; gone += 1 / 30) {
      other.position = { x: walker.x + Math.cos(turn) * 0.6, z: walker.z + Math.sin(turn) * 0.6 };
      const { nx, nz, dist } = navSteer(walker, b.x, b.z, 1 / 30);
      if (dist < 0.4) break;
      walker.x += nx / 30;
      walker.z += nz / 30;
      off = Math.max(off, offLine(a.x, a.z, (b.x - a.x) / long, (b.z - a.z) / long, walker.x, walker.z));
      high = Math.max(high, feetAt(null, walker.x, walker.z));
    }
    return { off, high, arrived: gone < 2 * long };
  };

  it('give way to each other, but nobody up onto the end of a bench that they go by', () => {
    expect(besides({ x: 2, z: 5 }, { x: 2, z: 15 }, 0)).toEqual({ off: expect.closeTo(1.9, 0), high: 0, arrived: true });
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(1)); // (when their way is looked for anew)
    useGameStore.setState({ buildings: [{ id: 't', type: 'long_table', x: -0.32, z: -0.24, rot: 0, yaw: -2.18, built: 1 }] });
    rebuildNav();
    for (let i = 0; i < 200; i++) {
      const from = { x: -3.25, z: -1.47 - 0.2 * (i % 4) };
      expect(besides(from, { x: 13.06, z: -4.76 }, -Math.PI / 2 + (i % 5 - 2) * 0.4), `walk ${i}`).toEqual({ off: expect.any(Number), high: 0, arrived: true });
    }
  });
});

describe('a walker steering round the trees and rocks (steerRound)', () => {
  it('turns from a tree ahead to the line that grazes its room — its circle and a walker\'s radius — on the side it leans to', () => {
    stand([tree('t', 0, 0)]); // r 0.55: room 1.1
    const a = { ...steerRound(null, 0, -2, 0, 1, 0, 10) };
    expect(offLine(0, -2, a.nx, a.nz, 0, 0)).toBeCloseTo(1.1, 9);
    expect(Math.hypot(a.nx, a.nz)).toBeCloseTo(1, 9);
    expect(a.nz).toBeGreaterThan(0);
    // leaning a little to -x, it goes round by -x
    const lean = { ...steerRound(null, 0, -2, -0.1, Math.sqrt(0.99), 0, 10) };
    expect(lean.nx).toBeLessThan(-0.5);
    expect(offLine(0, -2, lean.nx, lean.nz, 0, 0)).toBeCloseTo(1.1, 9);
    // a rock's room is its own, bigger, circle and the same radius
    stand([tree('r', 0, 0, { kind: 'rock', scale: 1.2 })]); // r 1.32: room 1.87
    const rock = steerRound(null, 0, -3, 0, 1, 0, 10);
    expect(offLine(0, -3, rock.nx, rock.nz, 0, 0)).toBeCloseTo(1.87, 9);
  });

  it('changes nothing for a tree it is walking up to, one behind it, one it passes clear of, one felled or of another place', () => {
    stand([tree('t', 0, 0)]);
    // making for a gatherer's anchor, 1.3 m from the trunk
    expect({ ...steerRound(null, 0, -2.4, 0, 1, 0, -1.3) }).toEqual({ nx: 0, nz: 1 });
    expect({ ...steerRound(null, 0, 2, 0, 1, 0, 10) }).toEqual({ nx: 0, nz: 1 });
    expect({ ...steerRound(null, 1.2, -2, 0, 1, 1.2, 10) }).toEqual({ nx: 0, nz: 1 });
    // and one further off than its room and STEER_AHEAD
    expect({ ...steerRound(null, 0, -2.7, 0, 1, 0, 10) }).toEqual({ nx: 0, nz: 1 });
    stand([tree('t', 0, 0, { respawnAt: 5 }), tree('a', 0, 0, { world: 'template-01' })]);
    expect({ ...steerRound(null, 0, -2, 0, 1, 0, 10) }).toEqual({ nx: 0, nz: 1 });
    // (that other one is in the way of whoever walks there)
    expect(steerRound('template-01', 0, -2, 0, 1, 0, 10).nx).not.toBe(0);
  });

  it('keeps a villager, a defender or a raider out of a trunk or a boulder it walks past', () => {
    stand([tree('t', 0.3, 0), tree('r', 20.2, 0, { kind: 'rock' })]);
    const walk = (move: (x: number, z: number) => { nx: number; nz: number }, from: number, to: number) => {
      let x = from, z = -5, least = Infinity;
      for (let k = 0; k < 400 && Math.hypot(x - to, z - 5) > 0.4; k++) {
        const { nx, nz } = move(x, z);
        x += (nx * 2.4) / 30;
        z += (nz * 2.4) / 30;
        least = Math.min(least, Math.hypot(x - (from === 0 ? 0.3 : 20.2), z));
      }
      return { least, arrived: Math.hypot(x - to, z - 5) <= 0.4 };
    };
    // navSteer (everyone the AI drives); a raider's path step (game/enemyAi/movement.ts)
    const agent: NavAgent = { x: 0, z: -5 };
    const viaNav = (x: number, z: number) => { agent.x = x; agent.z = z; return navSteer(agent, 0, 5, 1 / 30); };
    expect(walk(viaNav, 0, 0)).toEqual({ least: expect.any(Number), arrived: true });
    expect(walk(viaNav, 0, 0).least).toBeGreaterThan(0.55 + 0.4);
    const route: Route = { pts: [], i: 0, t: 0, tx: 0, tz: 0 };
    const m = { x: 20, z: -5 } as Mob;
    const raider = (x: number, z: number) => { m.x = x; m.z = z; return makePathStep(route, m, 1 / 30)(20, 5); };
    const past = walk(raider, 20, 20);
    expect(past.arrived).toBe(true);
    expect(past.least).toBeGreaterThan(1.1 + 0.4);
  });
});

describe('straight on (headFor)', () => {
  it('leads a guard round rocks that touch one another, and not in between', () => {
    // a bay of them, open towards him
    stand([[-4, 17], [-4, 19], [-3.5, 21], [-1.8, 22], [0, 22.3], [1.8, 22], [3.5, 21], [4, 19], [4, 17]].map(([x, z], i) => tree(`r${i}`, x, z, { kind: 'rock' })));
    for (let x = -3; x <= 3; x++) {
      const guard: NavAgent = { x, z: 8 };
      let seconds = 0;
      for (; seconds < 30 && Math.hypot(guard.x, guard.z - 30) > 0.5; seconds += 1 / 30) {
        const from = { x: guard.x, z: guard.z }, { nx, nz } = headFor(guard, 0, 30, 1 / 30);
        guard.x += nx * 2.7 / 30;
        guard.z += nz * 2.7 / 30;
        stopAtSolids(null, guard, from);
      }
      expect(seconds, `${x}`).toBeLessThan(15);
    }
  });
});
