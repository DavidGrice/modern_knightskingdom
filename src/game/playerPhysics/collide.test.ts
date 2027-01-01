// What stops the player, and what carries them: they walk in among things that are solid as they are drawn. (The walls of a
// keep are game/keepWalls.test.ts's, the rooms game/rooms.test.ts's, and a visited landscape landscape.test.ts's.)
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cartState } from '@/game/carts';
import { STUD_UNITS } from '@/game/data/builds';
import { FISHING_DOCK, POND, SIGNPOST, VILLAGE_HUT_HALF, VILLAGE_HUTS } from '@/game/data/world';
import { roomFor } from '@/game/solidGeometry';
import { solidsIn } from '@/game/solids';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding, ResourceNodeState } from '@/game/types';
import { UNIT } from '@/lib/scale';
import { frameOf } from './body';
import { collide } from './collide';
import { floorUnder } from './floor';

const st = () => useGameStore.getState();
/** how close they come to what is solid, on foot */
const R = frameOf(false).r;
/** where nothing else is, at home */
const X = 30, Z = -30;
const piece = (type: string, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: type, type, x: X, z: Z, y: 0, rot: 0, built: 1, world: null, ...over });
const lay = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });
/** where they are put who stand at (x, z) on foot, their feet at the height y */
const step = (x: number, z: number, y = 0) => collide(st(), false, { x, y, z }, x, z);

interface Walk { x: number; z: number; dx: number; dz: number; metres: number; y?: number; riding?: boolean; stride?: number }
/** A walk from (x, z) the way (dx, dz) looks, so many metres if nothing stops it, their feet following the floor as they do
 *  in the game: a little late up a step, and down at once. Where it ends, and how high they came. */
function walk({ x, z, dx, dz, metres, y = 0, riding = false, stride = 0.07 }: Walk) {
  const long = Math.hypot(dx, dz);
  let high = y;
  for (let gone = 0; gone < metres; gone += stride) {
    ({ nx: x, nz: z } = collide(st(), riding, { x, y, z }, x + dx / long * stride, z + dz / long * stride));
    const floor = floorUnder(st(), x, z, y, riding).y;
    y = Math.max(floor, y) === floor ? y + (floor - y) * 0.2 : floor;
    high = Math.max(high, y);
  }
  return { x, z, y, high };
}

beforeEach(() => useGameStore.setState({ buildings: [], nodes: [], destination: null, gateOpen: {} }));
afterEach(() => {
  Object.assign(cartState, { pushingId: null, hitchedId: null });
  useGameStore.setState({ buildings: [], nodes: [], destination: null });
});

describe("the player among the village's huts, by the signpost and among trees", () => {
  it('is put back out of a turned hut along its own nearer side', () => {
    const WALL = VILLAGE_HUT_HALF - 0.35; // (its roof hangs a stud out over its walls)
    for (const { x, z, yaw } of VILLAGE_HUTS) {
      // up against its own +x side, nearer than they fit, and 0.3 m along it: its +x lies along (cos yaw, -sin yaw), its +z along (sin yaw, cos yaw)
      const u = WALL + 0.1, v = 0.3, c = Math.cos(yaw), s = Math.sin(yaw);
      const { nx, nz } = step(x + u * c + v * s, z - u * s + v * c);
      expect([(nx - x) * c - (nz - z) * s, (nx - x) * s + (nz - z) * c]).toEqual([expect.closeTo(WALL + R, 6), expect.closeTo(v, 9)]);
    }
  });

  it("is put back out of the signpost's pole, and not when they stand under its boards or are above it", () => {
    const { nx, nz } = step(SIGNPOST.x + 0.1, SIGNPOST.z - 0.12);
    expect([nx, nz]).toEqual([SIGNPOST.x + 0.1, expect.closeTo(SIGNPOST.z - (STUD_UNITS * UNIT) / 2 - R, 6)]);
    expect(step(SIGNPOST.x + 0.7, SIGNPOST.z)).toEqual({ nx: SIGNPOST.x + 0.7, nz: SIGNPOST.z });
    expect(step(SIGNPOST.x + 0.1, SIGNPOST.z - 0.12, 2.9)).toEqual({ nx: SIGNPOST.x + 0.1, nz: SIGNPOST.z - 0.12 });
  });

  it('walks out on the dock to its end, and does not fall into the pond', () => {
    const { startX: x, startZ: z, endX, endZ } = FISHING_DOCK, dx = endX - x, dz = endZ - z, long = Math.hypot(dx, dz);
    const end = walk({ x: x - (dx / long) * 1.5, z: z - (dz / long) * 1.5, dx, dz, metres: 1.5 + long - 0.5 });
    // (to within a stride)
    expect(Math.hypot(end.x - endX + (dx / long) * 0.5, end.z - endZ + (dz / long) * 0.5)).toBeLessThan(0.1);
    expect(end.high).toBeCloseTo(0.28, 2);
  });

  it('goes round a tree that stands, and over the stump of one that was felled', () => {
    const tree: ResourceNodeState = { id: 't1', kind: 'tree', x: X, z: Z, scale: 1.2, yaw: 0, hitsLeft: 3, respawnAt: null };
    useGameStore.setState({ nodes: [tree] });
    expect(walk({ x: X - 3, z: Z, dx: 1, dz: 0, metres: 6 }).x).toBeCloseTo(X - 1.2 * 0.55 - R, 6);
    useGameStore.setState({ nodes: [{ ...tree, respawnAt: 5 }] });
    expect(walk({ x: X - 3, z: Z, dx: 1, dz: 0, metres: 6 }).x).toBeGreaterThan(X + 2.9);
  });
});

describe('the player at a cart', () => {
  it('is not stopped by where it stood once they have it along: they drive it, wherever it is now', () => {
    for (const [type, key] of [['warcart', 'pushingId'], ['bladecart', 'hitchedId']] as const) {
      lay(piece(type));
      expect(step(X - 0.6, Z)).not.toEqual({ nx: X - 0.6, nz: Z });
      cartState[key] = type;
      expect(step(X - 0.6, Z)).toEqual({ nx: X - 0.6, nz: Z });
      cartState[key] = null;
    }
  });

  it('is still stopped by another one', () => {
    lay(piece('warcart'), piece('bladecart', { x: X + 8 }));
    cartState.pushingId = 'warcart';
    expect(step(X + 8, Z)).not.toEqual({ nx: X + 8, nz: Z });
  });
});

describe('the player at a wall', () => {
  /** whether they stand clear of everything solid, where a walk has ended */
  const clear = ({ x, y, z }: { x: number; y: number; z: number }) => {
    const { step: up, tall } = frameOf(false);
    return roomFor(solidsIn(st().destination), [], x, z, { r: R - 1e-6, low: y + up, high: y + tall });
  };

  it.each(['stonewall', 'mc005', 'mc006', 'mc008', 'c2_wall'])('%s: is never through it, straight at it or on a slant, from either side', (type) => {
    lay(piece(type));
    for (const dz of [1, -1]) {
      for (let off = -2; off <= 2; off += 0.18) {
        for (const slant of [0, -0.25, 0.25, 1]) {
          const end = walk({ x: X + off - slant * 4, z: Z - dz * 4, dx: slant, dz, metres: 5.2 * Math.hypot(1, slant) });
          // its stone is 0.4 m thick, and stands on the line it was built on
          expect((Z - end.z) * dz, `from ${off} by ${slant}`).toBeGreaterThan(0.2 + R - 1e-6);
          expect(clear(end), `from ${off} by ${slant}`).toBe(true);
          expect(end.high, `from ${off} by ${slant}`).toBe(0);
        }
      }
    }
  });

  it('is stopped as well where it stands on the ground of another world', () => {
    const at = { world: 'template-03', x: 1548, z: 949.4, y: 13.3 };
    useGameStore.setState({ destination: 'template-03', buildings: [piece('stonewall', at)] });
    for (const [y, dz] of [[13.68, 1], [13.31, -1]]) {
      expect(walk({ x: at.x + 0.05, z: at.z - dz * 4, dx: 0, dz, metres: 6, y }).z).toBeCloseTo(at.z - dz * (0.2 + R), 6);
    }
  });

  it('goes through a gate and a door that stand open, clear of their posts, and not when they are shut', () => {
    for (const [type, wide, post] of [['gate', 1.6, 1.8], ['door', 0.667, 0.95]] as const) {
      lay(piece(type));
      const at = (x: number) => walk({ x: X + x, z: Z - 3, dx: 0, dz: 1, metres: 6 });
      useGameStore.setState({ gateOpen: { [type]: true } });
      for (const x of [0, wide - R - 0.02, R - wide + 0.02]) expect(at(x), type).toMatchObject({ x: expect.closeTo(X + x, 6), z: expect.closeTo(Z + 3, 0) });
      expect(at(post).z, type).toBeLessThan(Z);
      useGameStore.setState({ gateOpen: { [type]: false } });
      expect(at(0).z, type).toBeLessThan(Z);
    }
  });

  it('goes in at the open sides of a corner of walls, under its roof, and is stopped at its windows', () => {
    lay(piece('mc002'));
    expect(walk({ x: X, z: Z + 4, dx: 0, dz: -1, metres: 8 }).z).toBeCloseTo(Z - 1.2 + R, 6);
    expect(walk({ x: X - 4, z: Z, dx: 1, dz: 0, metres: 8 }).x).toBeCloseTo(X + 1.2 - R, 6);
    expect(walk({ x: X, z: Z - 4, dx: 0, dz: 1, metres: 8 }).z).toBeCloseTo(Z - 1.6 - R, 6);
  });

  it('does not come through even a thin one in the longest step there is, a roll at the slowest frame', () => {
    lay(piece('door'));
    useGameStore.setState({ gateOpen: { door: false } });
    for (let from = 0.5; from < 1.3; from += 0.05) {
      expect(walk({ x: X, z: Z - from - 0.5, dx: 0, dz: 1, metres: 3, stride: 0.75 }).z).toBeLessThan(Z);
      expect(walk({ x: X, z: Z + from + 0.5, dx: 0, dz: -1, metres: 3, stride: 0.75 }).z).toBeGreaterThan(Z);
    }
  });

  it('is not pushed into one by the bank of the pond', () => {
    // a block that stands askew across the bank, and they come along that: its side would lead them out into the water
    const bank = POND.radius - 0.4, edge = POND.x - bank;
    lay(piece('mc001', { x: edge - 0.6, z: POND.z, yaw: Math.PI / 4 }));
    for (let x = edge, z = POND.z - 5, i = 0; i < 120; i++) {
      ({ nx: x, nz: z } = collide(st(), false, { x, y: 0, z }, x, z + 0.07));
      expect(Math.hypot(x - POND.x, z - POND.z)).toBeGreaterThanOrEqual(bank - 1e-6);
      expect(clear({ x, y: 0, z }), `${x} ${z}`).toBe(true);
    }
  });

  it('is put out of what was built round them, or came down on them, and walks on', () => {
    lay(piece('gate'));
    useGameStore.setState({ gateOpen: { gate: false } });
    expect(step(X, Z + 0.05)).toEqual({ nx: X, nz: expect.closeTo(Z + 0.2 + R, 6) });
    lay(piece('mc001'));
    const out = step(X + 0.3, Z);
    expect(clear({ x: out.nx, y: 0, z: out.nz })).toBe(true);
    expect(Math.hypot(out.nx - X, out.nz - Z)).toBeLessThan(2.2);
  });
});

describe('what the player steps up on', () => {
  // bricks of four studs by one: 0.42 m high, 0.35 m deep along x, and 1.4 m wide
  const BRICK = 'gen_12_l301000', HIGH = 0.42, DEEP = 0.35;

  it('is a stair of bricks, each a stud behind the one below it', () => {
    lay(...[0, 1, 2, 3].map((i) => piece(BRICK, { id: `b${i}`, x: X + i * DEEP, y: i * HIGH })), piece('gen_48_l420100', { x: X + 3.5 * DEEP + 1.4, y: 4 * HIGH }));
    expect(walk({ x: X - 2, z: Z, dx: 1, dz: 0, metres: 5 }).y).toBeCloseTo(5 * HIGH, 1);
    // and not two bricks at once
    lay(...[0, 1].map((i) => piece(BRICK, { id: `b${i}`, y: i * HIGH })));
    expect(walk({ x: X - 2, z: Z, dx: 1, dz: 0, metres: 4 })).toMatchObject({ x: expect.closeTo(X - DEEP / 2 - R, 6), high: 0 });
  });

  it('is not the side of something whose ledges are too narrow to stand on', () => {
    // a chair, whose back rises behind its seat in two of them
    lay(piece('gen_10_l407900'));
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      expect(walk({ x: X - dx * 2, z: Z - dz * 2, dx, dz, metres: 4 }).high, `${dx},${dz}`).toBeLessThan(0.5);
    }
  });

  it('has to leave them room for their head', () => {
    // a brick, and a floor over it: 1.6 m of room on top of the one, and 2 m beside it
    const brick = piece('gen_48_l420100'), over = piece('gen_50_l420400', { y: 2.02 });
    lay(brick);
    expect(walk({ x: X - 4, z: Z, dx: 1, dz: 0, metres: 4 }).y).toBeCloseTo(HIGH, 2);
    lay(brick, over);
    expect(walk({ x: X - 4, z: Z, dx: 1, dz: 0, metres: 4 })).toMatchObject({ x: expect.closeTo(X - 1.4 - R, 0), high: 0 });
    lay(over);
    expect(walk({ x: X - 4, z: Z, dx: 1, dz: 0, metres: 4 }).x).toBeCloseTo(X, 0);
    // under the floor as they come to the brick, they stay there: they are not put out from under it on its other side
    lay(piece('gen_48_l420100', { x: X + 1.4 }), piece('gen_50_l420400', { id: 'floor', y: 2.02, rot: 1 }));
    expect(walk({ x: X - 4, z: Z, dx: 1, dz: 0, metres: 5 })).toMatchObject({ x: expect.closeTo(X - 0.3, 1), z: expect.closeTo(Z, 6), high: 0 });
  });

  it('is what still holds them up when only the edge of their feet is on it', () => {
    lay(piece('mc001'));
    const roof = 3.84, edge = X + 1.6;
    expect(floorUnder(st(), edge + 0.25, Z, roof, false).y).toBeCloseTo(roof, 6);
    expect(step(edge + 0.25, Z, roof)).toEqual({ nx: edge + 0.25, nz: Z }); // (the wall under them is not in their way)
    expect(floorUnder(st(), edge + 0.3, Z, roof, false).y).toBe(0);
  });
});

describe('the player on horseback', () => {
  it('rides over a plate, not onto a brick, and takes up more room to either side', () => {
    lay(piece('gen_38_l303500'));
    expect(walk({ x: X - 4, z: Z, dx: 1, dz: 0, metres: 8, riding: true }).x).toBeCloseTo(X + 4, 0);
    lay(piece('gen_48_l420100'));
    expect(walk({ x: X - 4, z: Z, dx: 1, dz: 0, metres: 8, riding: true })).toMatchObject({ x: expect.closeTo(X - 1.4 - frameOf(true).r, 6), high: 0 });
  });

  it('does not get up on a gun by its trail, from whichever side', () => {
    lay(piece('cannon'));
    for (let i = 0; i < 16; i++) {
      const dx = Math.sin(i * Math.PI / 8), dz = Math.cos(i * Math.PI / 8);
      for (const off of [-0.8, 0, 0.8]) {
        expect(walk({ x: X - 5 * dx + off * dz, z: Z - 5 * dz - off * dx, dx, dz, metres: 10, riding: true }).high, `${i}, ${off}`).toBeLessThan(0.36);
      }
    }
  });

  it('does not fit under the head of a door, but through a gate', () => {
    lay(piece('door'), piece('gate', { x: X + 10 }));
    useGameStore.setState({ gateOpen: { door: true, gate: true } });
    const through = (x: number, riding: boolean) => walk({ x, z: Z - 4, dx: 0, dz: 1, metres: 8, riding }).z > Z + 3;
    expect([through(X, false), through(X, true), through(X + 10, true)]).toEqual([true, false, true]);
  });
});
