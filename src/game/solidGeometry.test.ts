// The questions of whoever walks, stands, climbs or shoots, asked of a few solid things.
import { describe, expect, it } from 'vitest';
import { boxShape, type Shape } from './data/shapes';
import { barredAt, firstMet, levelRound, nearestRoom, putOutOf, roomFor, solidAt, topUnder, undersideOver, within, type Body, type Solid } from './solidGeometry';

/** a man on the ground */
const MAN: Body = { r: 0.4, low: 0.5, high: 1.8 };
const shape = (...blocks: Shape['blocks'][number][]): Shape => ({
  blocks, low: Math.min(...blocks.map((b) => b[1])), top: Math.max(...blocks.map((b) => b[4])),
  reach: Math.max(...blocks.map(([x0, , z0, x1, , z1]) => Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)))),
});
/** two posts 2 m apart and 3 m high, and a beam a metre thick over them */
const ARCH = shape([-1.5, 0, -0.5, -1, 3, 0.5], [1, 0, -0.5, 1.5, 3, 0.5], [-1.5, 3, -0.5, 1.5, 4, 0.5]);
/** a slab 4 m broad, 2 m high and 1 m deep */
const slab = (at: Partial<Parameters<typeof solidAt>[1]> = {}): Solid => solidAt(boxShape([4, 2, 1]), { x: 0, z: 0, ...at });

describe('room for somebody', () => {
  it('there is beside a thing and none in it, however far round it is turned', () => {
    const at = (turn: number, u: number, v: number) => roomFor([slab({ x: 10, z: 20, turn })], [], 10 + u * Math.cos(turn) + v * Math.sin(turn), 20 - u * Math.sin(turn) + v * Math.cos(turn), MAN);
    for (const turn of [0, 0.7, Math.PI / 2, 3, -1.2]) {
      expect([at(turn, 0, 0), at(turn, 1.9, 0.85), at(turn, 2.35, 0), at(turn, 0, -0.85)], `${turn}`).toEqual([false, false, false, false]);
      expect([at(turn, 1.9, 0.95), at(turn, 2.45, 0), at(turn, 0, -0.95), at(turn, 2.35, 0.85)], `${turn}`).toEqual([true, true, true, true]); // (the last past its corner)
    }
  });

  it('there is over what is no higher than a step, and under what is over his head', () => {
    const step = solidAt(boxShape([4, 0.5, 4]), { x: 0, z: 0 }), ledge = solidAt(boxShape([4, 0.6, 4]), { x: 0, z: 0 });
    expect([roomFor([step], [], 0, 0, MAN), roomFor([ledge], [], 0, 0, MAN)]).toEqual([true, false]);
    expect([1.7, 1.8].map((y) => roomFor([slab({ y })], [], 0, 0, MAN))).toEqual([false, true]);
    expect(roomFor([slab({ y: -1.6 })], [], 0, 0, MAN)).toBe(true);
    expect([0, 0.55, 0.65].map((x) => roomFor([solidAt(ARCH, { x: 0, z: 0 })], [], x, 0, MAN)), 'under an arch').toEqual([true, true, false]);
  });

  it('there is none in a tree', () => {
    const tree = { x: 5, z: 5, r: 0.6 };
    expect([5, 5.9, 6.01].map((x) => roomFor([], [tree], x, 5, MAN))).toEqual([false, false, true]);
  });
});

describe('somebody in the way of a thing', () => {
  it('is put out of it the shortest way, and slides along it', () => {
    expect(putOutOf([slab()], [], 1, 0.7, MAN)).toEqual({ x: 1, z: expect.closeTo(0.9, 6) });
    expect(putOutOf([slab()], [], 1, -0.7, MAN)).toEqual({ x: 1, z: expect.closeTo(-0.9, 6) });
    expect(putOutOf([slab()], [], 1.9, 0.1, MAN), 'from inside, by its nearest side').toEqual({ x: expect.closeTo(2.4, 6), z: 0.1 });
    expect(putOutOf([slab()], [], 3, 0, MAN)).toEqual({ x: 3, z: 0 });
    const corner = putOutOf([slab()], [], 2.2, 0.7, MAN)!; // round its corner, away from that
    expect(Math.hypot(corner.x - 2, corner.z - 0.5)).toBeCloseTo(0.4, 6);
    expect(putOutOf([slab({ turn: Math.PI / 2 })], [], 0.7, 1, MAN)).toEqual({ x: expect.closeTo(0.9, 6), z: expect.closeTo(1, 6) });
    expect(putOutOf([], [{ x: 0, z: 0, r: 1 }], 0, 1.2, MAN)).toEqual({ x: 0, z: expect.closeTo(1.4, 6) });
    expect(putOutOf([], [{ x: 0, z: 0, r: 1 }], 0, 0, MAN)).toEqual({ x: expect.closeTo(1.4, 6), z: 0 }); // (as good a way as any)
  });

  it('comes to stand in the corner of two walls, clear of both', () => {
    const walls = [slab({ z: -0.5 }), slab({ x: 2.5, z: 1.5, turn: Math.PI / 2 })]; // (their faces at z 0, x 2)
    expect(putOutOf(walls, [], 1.9, 0.1, MAN)).toEqual({ x: expect.closeTo(1.6, 5), z: expect.closeTo(0.4, 5) });
  });

  it('cannot be put anywhere between two walls with no room between them; the nearest room is somewhere else', () => {
    const walls = [slab({ z: -0.75 }), slab({ z: 0.75 })]; // half a metre apart
    expect(putOutOf(walls, [], 0, 0, MAN)).toBeNull();
    const room = nearestRoom(walls, [], 1.5, 0, MAN)!;
    expect(roomFor(walls, [], room.x, room.z, MAN)).toBe(true);
    expect(Math.hypot(room.x - 1.5, room.z)).toBeLessThan(1.3);
    expect(nearestRoom(walls, [], 9, 9, MAN)).toEqual({ x: 9, z: 9 });
    expect(nearestRoom([solidAt(boxShape([40, 3, 40]), { x: 0, z: 0 })], [], 0, 0, MAN)).toBeNull();
  });

  it('is not looked for in a slot which they would only just fit into', () => {
    // two walls, 0.8 m from the one to the other, and 0.92
    const between = (gap: number) => nearestRoom([slab({ z: -0.5 - gap / 2 }), slab({ z: 0.5 + gap / 2 })], [], 0, 0, MAN)!;
    expect([Math.hypot(between(0.8).x, between(0.8).z) > 1, between(0.94)]).toEqual([true, { x: 0, z: 0 }]);
  });

  it('is asked about what is within reach only', () => {
    const far = slab({ x: 30 }), by = slab({ x: 3 });
    expect(within([far, by], 0, 0, 1)).toEqual([by]);
  });
});

describe('what is under and over a spot', () => {
  const tower = [slab(), solidAt(boxShape([1, 1, 1]), { x: 0, y: 2, z: 0 })];

  it('is the highest top that one could step up to, and the lowest underside over one', () => {
    expect([1.9, 2, 2.9, 3].map((upTo) => topUnder(tower, 0, 0, 0.2, upTo))).toEqual([-Infinity, 2, 2, 3]);
    expect([topUnder(tower, 1, 0, 0.2, 9), topUnder(tower, 0.65, 0, 0.2, 9), topUnder(tower, 2.3, 0, 0.2, 9)]).toEqual([2, 3, -Infinity]);
    const arch = [solidAt(ARCH, { x: 0, y: 1, z: 0 })];
    expect([undersideOver(arch, 0, 0, 0.3, 2), undersideOver(arch, 0, 0, 0.3, 4.5), undersideOver(arch, 0, 0.9, 0.3, 2)]).toEqual([4, Infinity, Infinity]);
    expect([topUnder(arch, 0, 0, 0.3, 9), topUnder(arch, 0, 0, 0.3, 4.9)]).toEqual([5, -Infinity]);
  });

  it('is a floor to stand on only if it is level all round', () => {
    expect([levelRound(tower, 1.2, 0, 2, 0.3), levelRound(tower, 1.8, 0, 2, 0.3), levelRound(tower, 1.2, 0, 1.9, 0.3)]).toEqual([true, false, false]);
    expect([levelRound(tower, 0, 0, 3, 0.3), levelRound(tower, 0, 0, 3, 0.6)]).toEqual([true, false]);
    const stairs = [slab(), slab({ x: 3, y: 0.3 })];
    expect([levelRound(stairs, 0.5, 0, 2, 0.3), levelRound(stairs, 0.9, 0, 2, 0.3)], 'a step on it').toEqual([true, true]); // (what stands on it is roomFor's to say)
    expect(levelRound(stairs, 0.9, 0, 2.3, 0.3)).toBe(false);
  });
});

describe('a straight way through what is solid', () => {
  const met = (solids: Solid[], from: [number, number, number], to: [number, number, number], lean?: Parameters<typeof firstMet>[7]) => (
    firstMet(solids, ...from, to[0] - from[0], to[1] - from[1], to[2] - from[2], lean)
  );

  it('ends at the first thing on it, however that is turned', () => {
    expect(met([slab()], [0, 1, -10], [0, 1, 10])).toBeCloseTo(9.5 / 20, 9);
    expect(met([slab({ turn: Math.PI / 2 })], [0, 1, -10], [0, 1, 10])).toBeCloseTo(8 / 20, 9);
    expect(met([slab({ z: 5 }), slab()], [0, 1, -10], [0, 1, 10])).toBeCloseTo(9.5 / 20, 9);
    expect([met([slab()], [0, 2.5, -10], [0, 2.5, 10]), met([slab()], [2.5, 1, -10], [2.5, 1, 10]), met([slab()], [0, 1, -10], [0, 1, -1])]).toEqual([Infinity, Infinity, Infinity]);
    expect(met([slab()], [0, 1, 0], [0, 1, 10])).toBe(0);
    expect(met([slab()], [0, 9, 0], [0, 0, 0]), 'straight down').toBeCloseTo(7 / 9, 9);
  });

  it('goes through an arch, and not through its posts', () => {
    const arch = [solidAt(ARCH, { x: 0, y: 0.5, z: 0 })];
    expect([met(arch, [0, 1.5, -5], [0, 1.5, 5]), met(arch, [1.2, 1.5, -5], [1.2, 1.5, 5]), met(arch, [0, 4, -5], [0, 4, 5])]).toEqual([Infinity, expect.closeTo(0.45, 9), expect.closeTo(0.45, 9)]);
  });

  it('goes over what whoever looks leans over: what is close before them, and low', () => {
    const parapet = slab({ z: 1.5 }), lean = { near: 1.2, under: 2, feet: 0 }; // (its face a metre before them)
    expect([met([parapet], [0, 1.6, 0], [0, 0, 8]), met([parapet], [0, 1.6, 0], [0, 0, 8], lean)]).toEqual([expect.closeTo(1 / 8, 9), Infinity]);
    expect(met([parapet], [0, 1.6, 0], [0, 0, 8], { ...lean, near: 0.9 }), 'it is too far off').toBeCloseTo(1 / 8, 9);
    expect(met([parapet], [0, 1.6, 0], [0, 0, 8], { ...lean, under: 1.9 }), 'it is too high').toBeCloseTo(1 / 8, 9);
    expect(met([parapet, slab({ z: 6 })], [0, 1.6, 0], [0, 0, 8], lean), 'what is farther off stops it').toBeCloseTo(5.5 / 8, 9);
  });

  it('but not through the wall they stand on, down to its foot', () => {
    // it is half a metre before them, half a metre thick, and its parapet a metre high
    const wall = [solidAt(shape([-4, 0, 0.5, 4, 5, 1]), { x: 0, z: 0 })];
    const down = (far: number) => met(wall, [0, 5.2, 0], [0, 1.2, far], { near: 1.2, under: 5.6, feet: 4 });
    expect([down(9), down(4), down(3)]).toEqual([Infinity, Infinity, expect.closeTo(0.3, 9)]);
  });
});

describe('a straight way on foot', () => {
  const to = (x: number, z: number, dx: number, dz: number, ...solids: Solid[]) => barredAt(solids, x, z, dx, dz, MAN);

  it('goes on to where somebody comes up against the first thing on it, however that is turned', () => {
    // 4 m by 1 m about the middle: its side is half a metre from there, and he 0.4 m thick to every side
    expect(to(0, 5, 0, -10, slab())).toBeCloseTo((5 - 0.9) / 10);
    expect(to(0, 5, 0, -10, slab({ turn: Math.PI / 2 }))).toBeCloseTo((5 - 2.4) / 10);
    expect(to(0, 5, 0, -10, slab(), slab({ z: 2 }))).toBeCloseTo((5 - 2.9) / 10);
    expect([to(0, 5, 0, -4, slab()), to(3, 5, 0, -10, slab())]).toEqual([Infinity, Infinity]);
  });

  it('is barred by a slot that is narrower than they are, and not by an arch', () => {
    const slot = (gap: number) => [slab({ x: -2 - gap / 2 }), slab({ x: 2 + gap / 2 })];
    expect([to(0, 5, 0, -10, ...slot(0.7)) < 1, to(0, 5, 0, -10, ...slot(0.9)), to(0, 5, 0, -10, solidAt(ARCH, { x: 0, z: 0 }))]).toEqual([true, Infinity, Infinity]);
  });

  it('is not barred by what they are up against where they set out, nor by what is over their head or under their step', () => {
    expect([to(0, 0.8, 0, -10, slab()), to(0, 0.8, 0, 5, slab()), to(0, 5, 0, -10, slab({ y: 1.9 })), to(0, 5, 0, -10, slab({ y: -1.6 }))])
      .toEqual([Infinity, Infinity, Infinity, Infinity]);
  });
});
