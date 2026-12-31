// How people stand and walk who are not the player: on what is under them, and up to what is solid, at home and in the
// other worlds.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { plate } from '@/testing/ground';
import { BUILDABLE_BY_ID } from './data/buildables';
import { MADE } from './data/dressing';
import { KEEP_THRONE_POS } from './data/world';
import { frameOf } from './playerPhysics/body';
import { layHomeGround, mountGround, unmountGround } from './ground';
import { roomFor } from './solidGeometry';
import { solidsBy, solidsIn } from './solids';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding } from './types';
import { feetAt, footing, heldFor, isBy, notHeld, stopAtEdge, stopAtSolids, tellHeld, type OnFoot } from './walking';

const piece = (id: string, type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...over });
const build = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });
/** a slab that a step takes one up on (2.8 by 5.6 m), and how high it is */
const SLAB = 'gen_50_l420400', LOW = 0.42;
const DT = 1 / 30;
/** the player's own width: nobody fits where they do not */
const R = frameOf(false).r;

/** walks somebody from where they are, a step of `by` a frame; gives back the heights of their feet */
function walk(who: OnFoot, by: { x: number; z: number }, frames: number, world: string | null = null): number[] {
  return Array.from({ length: frames }, () => {
    const from = { x: who.x, z: who.z };
    who.x += by.x;
    who.z += by.z;
    stopAtSolids(world, who, from);
    return footing(world, who, DT);
  });
}

beforeEach(() => useGameStore.setState({ buildings: [], gateOpen: {}, keep: null, sites: [], nodes: [], destination: null, interior: null }));
afterEach(() => {
  layHomeGround(null);
  unmountGround();
});

describe('what somebody stands on', () => {
  it('is the ground, or a slab that a step takes them up on: up it and down again bit by bit', () => {
    build(piece('slab', SLAB, 20, 20));
    expect([feetAt(null, 20, 20), feetAt(null, 20, 26)]).toEqual([expect.closeTo(LOW, 6), 0]);
    const heights = walk({ x: 20, z: 15 }, { x: 0, z: 0.05 }, 220);
    expect([heights[0], Math.max(...heights), heights.at(-1)]).toEqual([0, expect.closeTo(LOW, 6), 0]);
    heights.forEach((y, i) => { if (i) expect(Math.abs(y - heights[i - 1])).toBeLessThan(0.2); });
  });

  it('is what stands in a room, for whoever followed the player into it: they go up the steps to the throne', () => {
    build(piece('k', 'keep', 0, 0));
    const { x, z } = KEEP_THRONE_POS, riser = MADE.greatDais[1] / 3, way = [{ x, z: z - 6 }, { x: 0, z: 0.15 }] as const;
    expect(new Set(walk({ ...way[0] }, way[1], 32))).toEqual(new Set([0]));
    useGameStore.setState({ interior: 'k' });
    const heights = walk({ ...way[0] }, way[1], 32);
    expect(heights[0]).toBe(0);
    expect(heights.at(-1)).toBeGreaterThan(2.5 * riser);
    heights.forEach((y, i) => { if (i) expect(y).toBeGreaterThanOrEqual(heights[i - 1]); });
    // ...and whoever is out in the meadow meanwhile goes by what is there
    build(piece('k', 'keep', 0, 0), piece('slab', SLAB, 20, 20));
    expect(feetAt(null, 20, 20)).toBeCloseTo(LOW, 6);
  });

  it('is not the end of a bench that they only brush by', () => {
    build(piece('t', 'long_table', 20, 20));
    const [wide, , deep] = BUILDABLE_BY_ID.long_table.size, [x, z] = [20 + wide / 2, 20 + deep / 2];
    expect([feetAt(null, x + 0.05, 20), feetAt(null, x - 0.2, z + 0.05), feetAt(null, x - 0.2, 20)]).toEqual([0, 0, expect.closeTo(0.42, 2)]);
  });

  it('is never what is higher than a step: they stay on the ground beside it', () => {
    build(piece('t', 'tower', 20, 20));
    expect(feetAt(null, 20, 20)).toBe(0);
  });

  it('is the ground of the world they are in, and what stands on it there', () => {
    build(piece('home', SLAB, 20, 20), piece('there', SLAB, 40, 20, { world: 'template-01', y: 5 }));
    mountGround('template-01', plate(30, 5, 20, 30));
    expect([feetAt('template-01', 20, 20), feetAt('template-01', 40, 20)]).toEqual([5, expect.closeTo(5 + LOW, 6)]);
    expect([feetAt(null, 20, 20), feetAt(null, 40, 20)]).toEqual([expect.closeTo(LOW, 6), 0]);
  });

  it('goes up and down with a hillside at once, however steep it is', () => {
    layHomeGround(plate(0, 10, 0, 60, 0.5));
    const heights = walk({ x: 0, z: 40 }, { x: 0.3, z: 0 }, 30);
    heights.forEach((y, i) => expect(y).toBeCloseTo(10 + (i + 1) * 0.15, 4));
  });

  it('taken from under them, lets them down to the ground, no faster than one falls', () => {
    build(piece('slab', SLAB, 20, 20));
    const who: OnFoot = { x: 20, z: 20 };
    feetAt(null, 20, 20);
    footing(null, who, 1);
    who.lift = 6; // (the top of something high that is gone)
    const heights = Array.from({ length: 90 }, () => footing(null, who, DT));
    expect(heights[0]).toBeCloseTo(6 - 8 * DT, 6);
    expect(heights.at(-1)).toBeCloseTo(LOW, 6);
    expect(heights).toEqual([...heights].sort((a, b) => b - a));
  });
});

describe('what stops somebody', () => {
  const WALL = piece('w', 'palisade', 20, 20);
  const clear = (x: number, z: number, room = R) => roomFor(solidsIn(null), [], x, z, { r: room - 0.02, low: 0.6, high: 1.7 });

  it('is a wall, up to its face; and they slide along it who go at it aslant', () => {
    build(WALL);
    const who: OnFoot = { x: 20, z: 17 };
    walk(who, { x: 0, z: 0.1 }, 60);
    expect(who.z).toBeLessThan(20);
    expect([clear(who.x, who.z), clear(who.x, who.z + 0.1)]).toEqual([true, false]);
    const x = who.x;
    walk(who, { x: 0.05, z: 0.05 }, 10);
    expect(who.x).toBeCloseTo(x + 0.5, 1);
    expect(clear(who.x, who.z)).toBe(true);
  });

  it('holds them up only while they get nowhere: not on an open way, and not when they stand', () => {
    build(WALL);
    const goes = (from: { x: number; z: number }, x: number, z: number) => {
      const who: OnFoot = { x: from.x + x, z: from.z + z };
      return stopAtSolids(null, who, from);
    };
    const who: OnFoot = { x: 20, z: 17 };
    walk(who, { x: 0, z: 0.1 }, 60);
    expect([goes(who, 0, 0.1), goes(who, 0.1, 0.02), goes(who, 0, -0.1), goes(who, 0, 0)]).toEqual([true, false, false, false]);
  });

  it('tells for how long: against it, going to and fro before it, and anew once they are somewhere else', () => {
    const held = notHeld();
    const goes = (seconds: number, x: number, isStopped: boolean, isGoing = true) => {
      let isElsewhere = false;
      for (let t = 0; t < seconds; t += 0.25) isElsewhere = tellHeld(held, { x, z: 0 }, isStopped, isGoing, 0.25) || isElsewhere;
      return [isElsewhere, heldFor(held)];
    };
    expect(goes(2, 0, true)).toEqual([true, 2]); // (they came there in its first quarter)
    expect(goes(1, 1, false)).toEqual([false, 2]);
    expect(goes(5, 1.5, false)).toEqual([false, 4]); // half of the eight seconds that they have not got away
    expect(goes(3, 1.5, false, false)).toEqual([false, 4]); // they stand there and want nowhere
    expect(goes(1, 2.5, false)).toEqual([true, 0.5]);
  });

  it('stops whoever is thrown at it as well, a blow or a ram sending them farther than a step', () => {
    build(WALL);
    const who: OnFoot = { x: 20, z: 22.5 };
    stopAtSolids(null, who, { x: 20, z: 19 });
    expect(who.z).toBeLessThan(20);
    // and be it something small, close to where they came from
    build(piece('b', 'barrel', 20, 21.2));
    Object.assign(who, { x: 20, z: 24.1 });
    stopAtSolids(null, who, { x: 20, z: 20.3 });
    expect(who.z).toBeLessThan(21.2);
  });

  it('is a tree as well, round which they slide', () => {
    useGameStore.setState({ nodes: [{ id: 't', kind: 'tree', x: 20, z: 20, scale: 1, respawnAt: null }] as never });
    const who: OnFoot = { x: 20.05, z: 17 };
    for (let i = 0; i < 80; i++) {
      walk(who, { x: 0, z: 0.1 }, 1);
      expect(Math.hypot(who.x - 20, who.z - 20)).toBeGreaterThan(0.55 + R - 0.02);
    }
    expect(who.z).toBeGreaterThan(21);
  });

  it('is nothing to whoever was set down on the other side of it, who is only put where there is room', () => {
    build(WALL);
    const far: OnFoot = { x: 20, z: 40 }, inIt: OnFoot = { x: 20, z: 20 };
    expect([stopAtSolids(null, far, { x: 20, z: 0 }), far]).toEqual([false, { x: 20, z: 40 }]);
    stopAtSolids(null, inIt, { x: 20, z: 0 });
    expect(clear(inIt.x, inIt.z)).toBe(true);
  });

  it('is only what stands in their own world', () => {
    build(piece('w', 'palisade', 40, 20, { world: 'template-01' }));
    mountGround('template-01', plate(40, 0, 20, 30));
    const there: OnFoot = { x: 40, z: 17 }, home: OnFoot = { x: 40, z: 17 };
    walk(there, { x: 0, z: 0.1 }, 60, 'template-01');
    walk(home, { x: 0, z: 0.1 }, 60);
    expect([there.z < 20, home.z]).toEqual([true, expect.closeTo(23, 6)]);
  });

  it('up on something is its edge, along which they go on', () => {
    build(piece('slab', SLAB, 20, 20));
    const goes = (dx: number, dz: number) => {
      const who: OnFoot = { x: 20, z: 20 };
      for (let i = 0; i < 80; i++) {
        const from = { x: who.x, z: who.z };
        who.x += dx;
        who.z += dz;
        stopAtEdge(null, who, from, LOW, 0.2);
      }
      return [who.x - 20, who.z - 20];
    };
    // 1.4 m to its side, and 2.8 m to its end
    expect(goes(0.05, 0.02)).toEqual([expect.closeTo(1.4, 1), expect.closeTo(1.6, 6)]);
    expect(goes(0.01, 0.05)).toEqual([expect.closeTo(0.8, 6), expect.closeTo(2.8, 1)]);
  });

  it('is between them and a spot, or only what is on that spot', () => {
    build(piece('bed', 'bed', 20, 20), piece('w', 'palisade', 20, 22));
    expect([isBy(null, { x: 20, z: 18 }, { x: 20, z: 20 }), isBy(null, { x: 20, z: 24 }, { x: 20, z: 20 })]).toEqual([true, false]);
  });
});

describe('what is by a spot (solidsBy)', () => {
  it('is all of the world that comes within a step of it, and the same list until something is different', () => {
    build(...Array.from({ length: 40 }, (_, i) => piece(`p${i}`, i % 3 ? 'palisade' : 'tower', 10 + (i % 8) * 6.3, 60 + Math.floor(i / 8) * 7.1, { rot: (i % 2) as 0 | 1 })));
    for (let x = 0; x < 64; x += 1.7) {
      for (let z = 50; z < 100; z += 1.9) {
        const by = solidsBy(null, x, z);
        const body = { r: 1.4, low: 0.1, high: 1.7 };
        expect(roomFor(by, [], x, z, body)).toBe(roomFor(solidsIn(null), [], x, z, body));
      }
    }
    const was = solidsBy(null, 12, 62);
    expect(solidsBy(null, 12.1, 62)).toBe(was);
    expect(was.length).toBeLessThan(solidsIn(null).length / 2);
    build();
    expect(solidsBy(null, 12, 62)).toEqual([]);
  });
});
