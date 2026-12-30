import { describe, expect, it } from 'vitest';
import { findPath, getNavGrid, getNavGridOrNull, hasLineOfSight, headFor, navBlocked, navOpen, navReachable, navShutAway, navSteer, rebuildNav, WALK_LOW } from '../navgrid';
import { shapeOf } from '../data/shapes';
import { useGameStore } from '../store/gameStore';
import { SIGNPOST, VILLAGE_HUT_HEIGHT, VILLAGE_HUTS } from '../data/world';
import { NPC_BY_ID } from '../data/npcs';
import type { PlacedBuilding } from '../types';
import { roomFor } from '../solidGeometry';
import { seatOf } from '../seats';
import { solidsIn } from '../solids';
import { feetAt } from '../walking';

let n = 0;
const piece = (type: string, x: number, z: number, extra: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ id: `t${++n}`, type, x, z, rot: 0, built: 1, ...extra });

/** a wall line along z = 8 from x = -12 to 12, with one gap three pieces wide around x = 0 */
function wallWithGap(): PlacedBuilding[] {
  const out: PlacedBuilding[] = [];
  for (let x = -12; x <= 12; x += 2) if (Math.abs(x) > 2) out.push(piece('wall', x, 8));
  return out;
}
function build(buildings: PlacedBuilding[]) {
  useGameStore.setState({ buildings });
  rebuildNav();
}

describe('home nav grid', () => {
  it('routes through the gap in a wall rather than through the masonry', () => {
    build(wallWithGap());
    expect(navBlocked(-6, 8)).toBe(true);
    expect(navBlocked(0, 8)).toBe(false);
    const path = findPath(-6, 2, -6, 14);
    expect(path).not.toBeNull();
    // findPath returns corners only (straight runs are dropped), so walk the polyline from the start point:
    // every step of it is on open ground, and where it crosses the wall line it is inside the gap
    const line = [{ x: -6, z: 2 }, ...path!];
    let crossX: number | null = null;
    for (let k = 1; k < line.length; k++) {
      const p = line[k - 1], q = line[k];
      const steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) * 4));
      for (let s = 1; s <= steps; s++) {
        const x = p.x + ((q.x - p.x) * s) / steps, z = p.z + ((q.z - p.z) * s) / steps;
        expect(navBlocked(x, z)).toBe(false);
      }
      if ((p.z - 8) * (q.z - 8) < 0) crossX = p.x + ((q.x - p.x) * (8 - p.z)) / (q.z - p.z);
    }
    expect(crossX).not.toBeNull();
    expect(Math.abs(crossX!)).toBeLessThan(3);
  });

  it('ignores a piece that is still under construction', () => {
    build([piece('wall', 4, 4, { built: 0.4 })]);
    expect(navBlocked(4, 4)).toBe(false);
    build([piece('wall', 4, 4)]);
    expect(navBlocked(4, 4)).toBe(true);
  });

  it('goes over a kerb and beneath what is over their head, and round what is as high as a barrel', () => {
    const blocked = (type: string, y = 0) => {
      build([piece(type, 4, 4, { y })]);
      return navBlocked(4, 4);
    };
    // a plate of road 0.42 m high, on the ground and 2 m up; a barrel
    expect([blocked('gen_50_l420400'), blocked('gen_50_l420400', 2), blocked('gen_50_l420400', 1), blocked('barrel')]).toEqual([false, false, true, true]);
  });

  it('goes round a table with its benches, though it could step over those', () => {
    const [low] = shapeOf('long_table').blocks.filter(([x0]) => x0 < -1).map(([, , , , top]) => top).sort((a, b) => b - a);
    expect(low).toBeLessThan(WALK_LOW);
    // (by the end of the bench, too far from the table itself for that to be in the way)
    build([piece('long_table', 4.5, 4.5)]);
    expect([2.5, 6.5].map((x) => navBlocked(x, 4.5))).toEqual([true, true]);
    for (const at of [[{ x: 4, z: 4 }], [{ x: 4.5, z: 4.5 }], [{ x: 4, z: 4, yaw: 0.8 }], [{ x: 4, z: 4 }, { x: 4, z: 7 }], [{ x: 4, z: 4 }, { x: 9, z: 4 }]]) {
      const tables = at.map((one) => piece('long_table', one.x, one.z, one));
      build(tables);
      const seats = tables.flatMap((table) => [0, 1, 2, 3].map((nth) => seatOf(table, nth).from));
      const about = Array.from({ length: 16 }, (_, i) => ({ x: 4 + 9 * Math.cos(i * Math.PI / 8), z: 4 + 9 * Math.sin(i * Math.PI / 8) }));
      for (const from of [...seats, ...about]) for (const to of seats) {
        if (from === to) continue;
        expect(navReachable(from.x, from.z, to.x, to.z)).toBe(true);
        const walker = { ...from }, feet: number[] = [];
        for (let t = 0; t < 20 && Math.hypot(to.x - walker.x, to.z - walker.z) > 0.2; t += 1 / 30) {
          const { nx, nz } = navSteer(walker, to.x, to.z, 1 / 30);
          walker.x += nx * 1.5 / 30;
          walker.z += nz * 1.5 / 30;
          feet.push(feetAt(null, walker.x, walker.z));
        }
        expect(Math.hypot(to.x - walker.x, to.z - walker.z)).toBeLessThan(0.21);
        expect(Math.max(...feet)).toBe(0);
      }
    }
  });

  it('leads past a table in the middle of a yard, on either side of it', () => {
    const side = [-3, -1, 1, 3], yard = side.flatMap((at) => [piece('palisade', 4 + at, 0), piece('palisade', 0, 4 + at, { rot: 1 }), piece('palisade', 8, 4 + at, { rot: 1 })]);
    for (const rot of [0, 1] as const) {
      build([...yard, piece('long_table', 4, 4, { rot })]);
      expect([[1.3, 1.3], [4, 1.3], [6.7, 1.3]].map(([x, z]) => [navShutAway(x, z), navReachable(4, 16, x, z)]), `turned ${rot}`).toEqual([1, 2, 3].map(() => [false, true]));
    }
  });

  it('goes by a door that stands by itself as if it were not there, until it is shut', () => {
    const door = piece('door', 4, 4), about = () => [3.5, 4.5].map((x) => navBlocked(x, 4));
    build([door]);
    expect(about()).toEqual([false, false]);
    useGameStore.getState().toggleGate(door.id);
    rebuildNav();
    expect(about()).toEqual([true, true]);
    useGameStore.setState({ gateOpen: {} });
  });

  it('knows whether one could go straight from a point to another, whichever way the wall runs that is between them', () => {
    build(wallWithGap());
    expect([navOpen(null, -6, 2, -6, 14), navOpen(null, 0, 2, 0, 14), navOpen(null, -10, 2, 10, 2)]).toEqual([false, true, true]);
    // the same from either end, and by a slant: cell by cell, as the grid has them
    const cells = (ax: number, az: number, bx: number, bz: number) => (
      Array.from({ length: 4001 }, (_, i) => navBlocked(ax + ((bx - ax) * i) / 4000, az + ((bz - az) * i) / 4000)).every((shut) => !shut)
    );
    for (let i = 0; i < 40; i++) {
      const [ax, az, bx, bz] = [-11.3 + i * 0.53, 1.2 + (i % 7) * 0.71, 9.7 - i * 0.47, 14.9 - (i % 5) * 0.83];
      expect([i, navOpen(null, ax, az, bx, bz)]).toEqual([i, cells(ax, az, bx, bz)]);
      expect(navOpen(null, bx, bz, ax, az)).toBe(navOpen(null, ax, az, bx, bz));
    }
    // off the grid nothing is known to stand in the way, nor in a world without one
    expect([navOpen(null, 900, 900, 950, 900), navOpen('dome', -6, 2, -6, 14)]).toEqual([true, true]);
  });

  it('heads straight for where one is going, and round what stands in between', () => {
    build(wallWithGap());
    expect(headFor({ id: 'a', x: 0, z: 2 }, 0, 14, 0.1)).toEqual({ nx: 0, nz: 1, dist: 12 });
    const who = { id: 'b', x: -6, z: 2 };
    let far = Infinity;
    for (let i = 0; i < 400 && far > 0.2; i++) {
      const { nx, nz, dist } = headFor(who, -6, 14, 0.1), step = Math.min(dist, 0.1);
      who.x += nx * step;
      who.z += nz * step;
      far = Math.hypot(who.x + 6, who.z - 14);
      expect(roomFor(solidsIn(null), [], who.x, who.z, { r: 0.3, low: 0.6, high: 1.7 })).toBe(true);
    }
    expect(far).toBeLessThanOrEqual(0.2);
  });

  it('leads to the side of a wall that a spot close to it is on', () => {
    // a wall 0.5 m thick from x = -12 to 12, open at both ends
    const wall = Array.from({ length: 7 }, (_, i) => piece('palisade', i * 4 - 12, 8));
    build(wall);
    for (const [z, side] of [[7.4, -1], [8.6, 1]]) {
      expect(navBlocked(0, z)).toBe(true);
      for (const from of [0, 16]) {
        const end = findPath(0, from, 0, z)?.at(-1);
        expect([z, from, Math.sign((end?.z ?? z) - 8)]).toEqual([z, from, side]);
      }
    }
  });

  it('knows a spot that nobody comes to, for want of room about it', () => {
    const pen = [piece('palisade', 0, 6), piece('palisade', 0, 10), piece('palisade', -2, 8, { rot: 1 }), piece('palisade', 2, 8, { rot: 1 })];
    const store = piece('stockpile', 0, 8);
    build([store]);
    expect([navShutAway(0, 8), navReachable(0, 0, 0, 8)]).toEqual([false, true]);
    build([store, ...pen]);
    expect([navShutAway(0, 8), navReachable(0, 0, 0, 8)]).toEqual([true, false]);
    build([store, ...pen.slice(1)]);
    expect([navShutAway(0, 8), navReachable(0, 0, 0, 8)]).toEqual([false, true]);
  });

  it('gives a route between two open points and none to a point far off the grid', () => {
    build([]);
    expect(findPath(0, 0, 20, 20)).not.toBeNull();
    expect(findPath(0, 0, 5000, 5000)).toBeNull();
    expect(hasLineOfSight(0, 1.2, 0, 20, 1.2, 20)).toBe(true);
  });
});

describe("the village's huts and the signpost", () => {
  it('block the cells they stand on, and leave open the spots Alric and Beda stand at', () => {
    build([]);
    for (const h of VILLAGE_HUTS) expect(navBlocked(h.x, h.z)).toBe(true);
    expect(navBlocked(SIGNPOST.x, SIGNPOST.z)).toBe(true);
    // within a walker's radius of its pole or of its boards, and clear of them a cell further on
    expect(navBlocked(SIGNPOST.x + 0.9, SIGNPOST.z)).toBe(true);
    expect(navBlocked(SIGNPOST.x + 2.2, SIGNPOST.z)).toBe(false);
    const { farmer_alric: alric, miller_beda: beda } = NPC_BY_ID;
    expect([alric.x, alric.z, navBlocked(alric.x, alric.z)]).toEqual([-40, 38, false]);
    expect(navBlocked(beda.x, beda.z)).toBe(false);
    // where Beda stood before her hut was solid: its cell is blocked now
    expect(navBlocked(-35, 42)).toBe(true);
  });

  it('stop a sightline at walker height through them, as turned as they are drawn, and not one over a hut', () => {
    build([]);
    const [alric, beda] = VILLAGE_HUTS;
    expect(hasLineOfSight(alric.x - 4, 1.2, alric.z, alric.x + 4, 1.2, alric.z)).toBe(false);
    expect(hasLineOfSight(beda.x, 1.2, beda.z - 4, beda.x, 1.2, beda.z + 4)).toBe(false);
    const [under, over] = [VILLAGE_HUT_HEIGHT - 0.1, VILLAGE_HUT_HEIGHT + 0.1];
    expect(hasLineOfSight(alric.x - 4, under, alric.z, alric.x + 4, under, alric.z)).toBe(false);
    expect(hasLineOfSight(alric.x - 4, over, alric.z, alric.x + 4, over, alric.z)).toBe(true);
    expect(hasLineOfSight(SIGNPOST.x, 1.55, SIGNPOST.z - 4, SIGNPOST.x, 1.55, SIGNPOST.z + 4)).toBe(false);
    // (beside its pole, under its boards, and over them)
    for (const [aside, up] of [[0.6, 1.55], [0, 2.9]]) {
      expect(hasLineOfSight(SIGNPOST.x + aside, up, SIGNPOST.z - 4, SIGNPOST.x + aside, up, SIGNPOST.z + 4)).toBe(true);
    }
    // a line 1.77 m off Alric's hut's centre, square to the way north-east of it: across the corner of an unturned
    // square of its size (whose corner is 1.98 m out that way), clear of the hut turned by 0.2 pi (1.60 m out)
    const along = (t: number) => [alric.x + 1.25 + t * Math.SQRT1_2, 1.2, alric.z + 1.25 - t * Math.SQRT1_2] as const;
    expect(hasLineOfSight(...along(-3), ...along(3))).toBe(true);
  });
});

describe('getNavGrid / getNavGridOrNull', () => {
  it('home is the fixed grid and a destination gets its own cached window grid', () => {
    const home = getNavGrid(null);
    expect(home.mode).toBe('fixed');
    const dest = getNavGrid('template-01');
    expect(dest.mode).toBe('window');
    expect(getNavGrid('template-01')).toBe(dest);
    expect(getNavGridOrNull('template-01')).toBe(dest);
  });

  it('throws for a region that does not exist, and the OrNull form fails open instead', () => {
    expect(() => getNavGrid('no-such-place')).toThrow(/not a known destination/);
    expect(getNavGridOrNull('no-such-place')).toBeNull();
  });
});
