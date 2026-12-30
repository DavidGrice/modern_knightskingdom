import { describe, expect, it } from 'vitest';
import { area, fills, passes } from '@/testing/shapes';
import {
  boxOfPoints, changedIn, cornersOf, farFromLine, isSameGround, kindNumber, LAND_KINDS, meet, oblongPatch, pieceOf, roundPatch, stripPatch,
  type Box, type Built, type HeightGrid, type KindGrid, type Land, type LandKind, type LandPiece, type Patch, type Tree,
} from './land';
import type { Line, Point } from './outlines';
import { mulberry32 } from './rng';

const box = (minX: number, minZ: number, maxX: number, maxZ: number): Box => ({ minX, minZ, maxX, maxZ });
const NOTHING: Land = { beyond: 'grass', patches: [], trees: [], ways: [], built: [] };
/** a grid with its first point at (x0, z0), told by what is at each point */
function grid(cols: number, rows: number, kind: (x: number, z: number) => LandKind, x0 = 0, z0 = 0, step = 1): KindGrid {
  const kinds = Uint8Array.from({ length: cols * rows }, (_, n) => kindNumber(kind(x0 + (n % cols) * step, z0 + Math.floor(n / cols) * step)));
  return { x0, z0, step, cols, rows, kinds };
}
/** and one of heights */
function relief(cols: number, rows: number, height: (x: number, z: number) => number, x0 = 0, z0 = 0, step = 1): HeightGrid {
  const heights = Float32Array.from({ length: cols * rows }, (_, n) => height(x0 + (n % cols) * step, z0 + Math.floor(n / cols) * step));
  return { x0, z0, step, cols, rows, heights };
}
/** the outlines of all that is of a kind on a piece, on the ground and over it */
const areasOf = (piece: LandPiece, of: LandKind): Point[][] => piece.layers().flatMap(({ kind, areas }) => (kind === of ? areas : []));

describe('the shapes that are laid over a land', () => {
  it('all go round as a clock does', () => {
    const shapes = [
      roundPatch('water', 5, 5, 3), oblongPatch('floor', 5, 5, 3, 1), oblongPatch('floor', 5, 5, 3, 1, 1), oblongPatch('floor', 5, 5, 3, 1, -2),
      stripPatch('water', [[0, 0], [10, 0], [10, 10]], 1), stripPatch('water', [[10, 10], [0, 0]], 1),
    ];
    for (const { corners } of shapes) expect(area(corners)).toBeGreaterThan(0);
  });

  it('are as large as they say', () => {
    expect(area(roundPatch('water', 5, 5, 3).corners)).toBeCloseTo(Math.PI * 9, 0);
    expect(area(oblongPatch('floor', 5, 5, 3, 1, 0.7).corners)).toBeCloseTo(12, 9);
    expect(area(stripPatch('water', [[0, 0], [4, 0], [10, 0]], 1.5).corners)).toBeCloseTo(30, 9);
  });

  it('are so far from a spot as the nearest point of a side is', () => {
    expect([farFromLine([0, 0], [10, 0], 4, 3), farFromLine([0, 0], [10, 0], 13, 4), farFromLine([0, 0], [10, 0], -3, 4)]).toEqual([3, 5, 5]);
    expect(farFromLine([2, 2], [2, 2], 5, 6)).toBe(5); // (one that has no length)
  });

  it('lie where a thing that is turned lies', () => {
    // a quarter turn to the left takes its east side to the north
    const [, ne] = cornersOf({ x: 10, z: 20, turn: Math.PI / 2, halfX: 3, halfZ: 1 });
    expect(ne[0]).toBeCloseTo(9, 9);
    expect(ne[1]).toBeCloseTo(17, 9);
  });
});

describe('a piece of a land', () => {
  const isle: Land = { ...NOTHING, beyond: 'none', grid: grid(40, 40, (x, z) => (Math.hypot(x - 20, z - 20) < 12 ? (x < 20 ? 'grass' : 'rock') : 'none')) };

  it('says what it is made of, and a hole in it first', () => {
    expect(pieceOf(isle, box(0, 0, 40, 40)).kinds).toEqual(['none', 'grass', 'rock']);
    expect(pieceOf(isle, box(14, 19, 15, 20)).kinds).toEqual(['grass']);
    expect(pieceOf(isle, box(500, 500, 540, 540)).kinds).toEqual(['none']);
    expect(pieceOf(NOTHING, box(0, 0, 10, 10)).kinds).toEqual(['grass']);
  });

  it('has an outline round all that is of a kind, and the two sides of a border at the same place', () => {
    const piece = pieceOf(isle, box(0, 0, 40, 40)), grass = areasOf(piece, 'grass'), rock = areasOf(piece, 'rock');
    expect(fills(grass, 12, 20) && fills(rock, 28, 20)).toBe(true);
    expect(fills(grass, 28, 20) || fills(rock, 12, 20) || fills(grass, 20, 5)).toBe(false);
    const both = [...grass, ...rock].reduce((sum, line) => sum + area(line), 0);
    expect(both).toBeGreaterThan(Math.PI * 12 ** 2 * 0.95);
    expect(both).toBeLessThan(Math.PI * 12 ** 2 * 1.05);
  });

  it('leaves a hole where there is another kind', () => {
    const pond: Land = { ...NOTHING, grid: grid(40, 40, (x, z) => (Math.hypot(x - 20, z - 20) < 6 ? 'water' : 'grass')) };
    const grass = areasOf(pieceOf(pond, box(0, 0, 40, 40)), 'grass');
    expect(fills(grass, 3, 3)).toBe(true);
    expect(fills(grass, 20, 20)).toBe(false);
  });

  it.each([[1, undefined, 3], [1, 8, 8], [0.35, undefined, 3], [0.35, 6.4, 6.4], [2, 5, 5]])('closes its outlines outside of the box, as far off as it is asked: points %s apart, %s', (step, near, far) => {
    const wide: Land = { ...NOTHING, grid: grid(Math.ceil(100 / step), Math.ceil(100 / step), () => 'sand', 0, 0, step) }, without: Land = { ...NOTHING, beyond: 'sand' };
    for (const land of [wide, without]) {
      const [line, ...more] = areasOf(pieceOf(land, box(20, 20, 50, 50), near), 'sand');
      expect(more).toEqual([]);
      for (const [x, z] of line) expect(x <= 20 - far || x >= 50 + far || z <= 20 - far || z >= 50 + far, `${x} ${z}`).toBe(true);
      expect(fills([line], 20, 20) && fills([line], 50, 50)).toBe(true);
    }
  });

  it('has every kind where it is and nowhere else, however the land is mixed', () => {
    // (blocks of four by four, each of any kind: all of a kind may lie in one corner, along the edge, or everywhere)
    const dice = mulberry32(5), blocks = Array.from({ length: 144 }, () => LAND_KINDS[Math.floor(dice() ** 2 * LAND_KINDS.length)]);
    const mixed: Land = { ...NOTHING, beyond: 'none', grid: grid(48, 48, (x, z) => blocks[Math.floor(z / 4) * 12 + Math.floor(x / 4)]) };
    for (const part of [box(0, 0, 47, 47), box(8, 8, 24, 24), box(-10, 30, 10, 60), box(40, 40, 44, 44)]) {
      const piece = pieceOf(mixed, part), all = new Map(LAND_KINDS.map((kind) => [kind, areasOf(piece, kind)]));
      for (let z = Math.ceil((part.minZ - 1.5) / 4) * 4 + 1.5; z <= part.maxZ; z += 4) {
        for (let x = Math.ceil((part.minX - 1.5) / 4) * 4 + 1.5; x <= part.maxX; x += 4) {
          expect([x, z, LAND_KINDS.filter((kind) => fills(all.get(kind)!, x, z))]).toEqual([x, z, [piece.kindAt(x, z)]]);
        }
      }
      expect(LAND_KINDS.filter((kind) => all.get(kind)!.length)).toEqual(piece.kinds);
    }
  });

  it('goes on past the edge of the grid with what lies beyond', () => {
    const land: Land = { ...NOTHING, beyond: 'grass', grid: grid(20, 20, () => 'rock') };
    const piece = pieceOf(land, box(-20, -20, 40, 40));
    expect(piece.kindAt(-15, 5)).toBe('grass');
    expect(piece.kindAt(35, 5)).toBe('grass');
    expect(piece.kindAt(5, 5)).toBe('rock');
    expect(fills(areasOf(piece, 'grass'), -15, 5) && !fills(areasOf(piece, 'grass'), 10, 10)).toBe(true);
    const without = pieceOf(NOTHING, box(0, 0, 10, 10));
    expect(fills(areasOf(without, 'grass'), 5, 5)).toBe(true);
    expect(areasOf(without, 'water')).toEqual([]);
  });

  it('has the shapes that are laid over it, the later over the earlier', () => {
    const shore: Land = { ...NOTHING, patches: [roundPatch('sand', 10, 10, 6), roundPatch('water', 10, 10, 4), roundPatch('water', 90, 90, 4)] };
    const piece = pieceOf(shore, box(0, 0, 20, 20));
    expect(piece.kinds).toEqual(['grass', 'sand', 'water']);
    expect([piece.kindAt(10, 10), piece.kindAt(15, 10), piece.kindAt(19, 10)]).toEqual(['water', 'sand', 'grass']);
    expect(areasOf(piece, 'water')).toHaveLength(1);
    expect(areasOf(piece, 'water')[0]).toHaveLength(40);
    expect(piece.patches.map(({ kind }) => kind)).toEqual(['sand', 'water']);
    // the same over a grid
    const over = pieceOf({ ...shore, grid: grid(30, 30, () => 'rock') }, box(0, 0, 20, 20));
    expect([over.kindAt(10, 10), over.kindAt(19, 10)]).toEqual(['water', 'rock']);
    expect(areasOf(over, 'water')).toHaveLength(1);
  });

  it('is to be laid with its ground first, a kind at a time, and then what lies over that, as one lies over the other', () => {
    const dyke: Land = {
      ...NOTHING, beyond: 'snow', grid: grid(40, 40, (x, z) => (x < 10 ? 'floor' : z < 20 ? 'rock' : 'grass')),
      patches: [roundPatch('water', 20, 20, 8), oblongPatch('floor', 20, 14, 2, 6), oblongPatch('floor', 24, 14, 2, 6), roundPatch('water', 20, 12, 1), roundPatch('sand', 90, 90, 4)],
    };
    const layers = pieceOf(dyke, box(0, 0, 40, 40)).layers();
    expect(layers.map(({ kind, over, areas }) => [kind, over, areas.length])).toEqual([
      ['grass', false, 1], ['floor', false, 1], ['rock', false, 1], ['snow', false, 2], ['water', true, 1], ['floor', true, 2], ['water', true, 1],
    ]);
  });

  it('has on top of its layers, wherever one looks, what the land is made of there', () => {
    const dice = mulberry32(9), far = () => 2 + dice() * 5, kinds = ['floor', 'water', 'earth', 'snow'] as const;
    for (let go = 0; go < 20; go++) {
      const patches = Array.from({ length: 12 }, (): Patch => oblongPatch(kinds[Math.floor(dice() * 4)], dice() * 40, dice() * 40, far(), far(), dice() * 3));
      const land: Land = { ...NOTHING, beyond: 'none', grid: grid(40, 40, (x) => (x < 20 ? 'rock' : 'snow')), patches }, piece = pieceOf(land, box(5, 5, 35, 35)), layers = piece.layers();
      for (let i = 0; i < 100; i++) {
        const x = 5 + dice() * 30, z = 5 + dice() * 30;
        if (Math.abs(x - 19.5) < 1) continue; // (where the ground goes over from the one to the other)
        expect(layers.findLast(({ areas }) => fills(areas, x, z))!.kind, `${x} ${z}`).toBe(piece.kindAt(x, z));
      }
    }
  });

  it('knows how high it is between its points, and which way it rises', () => {
    const slope: Land = { ...NOTHING, relief: relief(21, 21, (x, z) => 3 + x * 0.5 - z * 0.25, 100, 200) };
    const piece = pieceOf(slope, box(100, 200, 120, 220));
    expect(piece.heightAt(105.5, 210.25)).toBeCloseTo(3 + 105.5 * 0.5 - 210.25 * 0.25, 4);
    const [east, south] = piece.slopeAt(110, 210);
    expect(east).toBeCloseTo(0.5, 5);
    expect(south).toBeCloseTo(-0.25, 5);
    expect(piece.heightAt(0, 0)).toBe(0);
    expect(piece.slopeAt(100, 210)[0]).toBe(0); // (nothing is known to the west of it)
    expect(pieceOf(NOTHING, box(0, 0, 9, 9)).heightAt(3, 3)).toBe(0);
    expect(pieceOf(NOTHING, box(0, 0, 9, 9)).slopeAt(3, 3)).toEqual([0, 0]);
  });

  it('can say how much it rises over a longer way, where a step is not much', () => {
    const step: Land = { ...NOTHING, relief: relief(41, 41, (x) => (x < 20 ? 0 : 1)) }, piece = pieceOf(step, box(0, 0, 40, 40));
    expect([piece.slopeAt(19.5, 20)[0], piece.slopeAt(19.5, 20, 8)[0], piece.slopeAt(5, 20, 8)[0]]).toEqual([0.5, 1 / 16, 0]);
    expect(piece.slopeAt(19.5, 20, 25)).toEqual([0, 0]); // (nothing is known so far off)
  });

  it('says whether it is all as high as the rest', () => {
    expect([pieceOf(NOTHING, box(0, 0, 9, 9)).level, pieceOf({ ...NOTHING, relief: relief(9, 9, () => 0) }, box(0, 0, 9, 9)).level]).toEqual([true, false]);
  });

  it('draws a line at every so many metres of height, the lowest first', () => {
    const slope: Land = { ...NOTHING, relief: relief(21, 11, (x) => x) };
    const lines = pieceOf(slope, box(0, 0, 20, 10)).heightLines(5);
    expect(lines.map(({ height }) => height)).toEqual([5, 10, 15]);
    for (const { points, height } of lines) for (const [x] of points) expect(x).toBeCloseTo(height, 5);
    expect(pieceOf(NOTHING, box(0, 0, 9, 9)).heightLines(5)).toEqual([]);
  });

  it('works on a finer grid as well', () => {
    const fine: Land = { ...NOTHING, beyond: 'none', grid: grid(101, 101, (x) => (x > 12 && x < 18 ? 'hedge' : 'path'), 0, 0, 0.35) };
    const piece = pieceOf(fine, box(0, 0, 32, 32)), [hedge] = areasOf(piece, 'hedge');
    expect(piece.kindAt(15, 15)).toBe('hedge');
    expect(piece.kindAt(11, 15)).toBe('path');
    expect(Math.min(...hedge.map(([x]) => x))).toBeCloseTo(12.1, 0);
    expect(area(hedge) / 6).toBeGreaterThan(32);
  });

  it('has what stands there or comes close to it, and nothing else', () => {
    const wall = (x: number, z: number): Built => ({ kind: 'wall', x, z, turn: 0, halfX: 4, halfZ: 1 });
    const land: Land = {
      ...NOTHING, trees: [{ x: 5, z: 5, r: 2 }, { x: 23, z: 5, r: 2 }, { x: 33, z: 5, r: 2 }, { x: 35, z: 5, r: 2 }],
      ways: [{ line: [[-50, 10], [80, 10]], half: 3 }, { line: [[-50, 90], [80, 90]], half: 3 }],
      built: [wall(10, 10), wall(25, 10), wall(60, 10)],
    };
    const piece = pieceOf(land, box(0, 0, 20, 20));
    expect(piece.trees.map(({ x }) => x)).toEqual([5, 23]);
    expect(piece.ways).toHaveLength(1);
    expect(piece.built.map(({ x }) => x)).toEqual([10, 25]);
    expect(pieceOf(land, box(0, 0, 20, 20), 12).trees.map(({ x }) => x)).toEqual([5, 23, 33]); // (and so much more if it is asked to look farther)
  });

  it('can have one tree stand for all that are near it, and it is the same one on every piece', () => {
    const dice = mulberry32(3), trees = Array.from({ length: 600 }, (): Tree => ({ x: dice() * 60 - 30, z: dice() * 60 - 30, r: 1 + dice() }));
    const wood: Land = { ...NOTHING, trees }, fewer = (one: Box, every: number, near?: number) => pieceOf(wood, one, near).fewerTrees(every);
    const all = fewer(box(-40, -40, 40, 40), 8), square = ({ x, z }: Tree) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    expect(new Set(all.map(square)).size).toBe(all.length);
    expect(new Set(all.map(square))).toEqual(new Set(trees.map(square)));
    for (const part of [box(-32, -32, 0, 0), box(0, -32, 32, 0), box(-3, 5, 2, 9)]) {
      const here = pieceOf(wood, part);
      expect(here.fewerTrees(8)).toEqual(here.trees.filter((tree) => all.includes(tree)));
    }
    // (no farther apart than what has changed is looked for)
    expect(fewer(box(-40, -40, 40, 40), 500)).toEqual(fewer(box(-40, -40, 40, 40), 12));
    expect(fewer(box(-40, -40, 40, 40), 500, 5)).toEqual(fewer(box(-40, -40, 40, 40), 20, 5));
  });

  it('may know its heights by other points than what it is made of', () => {
    const land: Land = { ...NOTHING, grid: grid(60, 60, () => 'path', 0, 0, 0.35), relief: relief(40, 40, (x) => x * 2, -10, -10) };
    const piece = pieceOf(land, box(0, 0, 40, 25));
    expect(piece.kinds).toEqual(['grass', 'path']);
    expect(piece.heightAt(5, 5)).toBeCloseTo(10, 5);
    expect(piece.slopeAt(20, 20)[0]).toBeCloseTo(2, 5);
    expect(piece.heightLines(20).map(({ height }) => height)).toEqual([0, 20, 40]);
  });

  it('has a place in the order for every kind', () => {
    expect(LAND_KINDS[0]).toBe('none');
    expect(LAND_KINDS.indexOf('water')).toBeGreaterThan(LAND_KINDS.indexOf('bank'));
    expect(LAND_KINDS.indexOf('snow')).toBeGreaterThan(LAND_KINDS.indexOf('rock'));
  });
});

describe('where all of a kind ends', () => {
  const room = oblongPatch('floor', 5, 5, 5, 5), at = (patches: Patch[]) => pieceOf({ ...NOTHING, patches }, box(-10, -10, 40, 40)).layers().find(({ kind }) => kind === 'floor')!.ends;
  const long = (lines: readonly Line[]) => lines.reduce((sum, { points, closed }) => sum + points.reduce((all, [x, z], i) => {
    const next = points[i + 1] ?? (closed ? points[0] : undefined);
    return next ? all + Math.hypot(next[0] - x, next[1] - z) : all;
  }, 0), 0);

  it('is all along its outlines if none of it touches more of it', () => {
    expect(at([room])).toBeNull();
    expect(at([room, oblongPatch('floor', 15, 5, 4, 5)])).toBeNull(); // (a meter apart)
    expect(at([room, oblongPatch('water', 14, 5, 4, 5)])).toBeNull(); // (another kind)
  });

  it('has no line across the way from a room into a passage', () => {
    const lines = at([room, oblongPatch('floor', 15, 5, 5, 1)])!; // (four metres round the room are not there: two of its wall, two of the passage)
    expect([lines.length, long(lines)]).toEqual([2, 40 + 24 - 4]);
    expect([passes(lines, 10, 5), passes(lines, 10, 4.5), passes(lines, 10, 2), passes(lines, 10, 8), passes(lines, 15, 4), passes(lines, 20, 5), passes(lines, 0, 0)])
      .toEqual([false, false, true, true, true, true, true]);
  });

  it('is told in as few lines as there are, whichever corner it begins at', () => {
    // (the passage leaves the room by its north side, at its first corner, or in the middle of its west side)
    for (const passage of [oblongPatch('floor', 5, -5, 1, 5), oblongPatch('floor', 1, -5, 1, 5), oblongPatch('floor', -5, 5, 5, 1), oblongPatch('floor', -5, 1, 5, 1)]) {
      const lines = at([room, passage])!;
      expect([lines.length, lines.every(({ closed }) => !closed), Number(long(lines).toFixed(6))]).toEqual([2, true, 60]);
    }
  });

  it('leaves out what lies within another, and what two have in common', () => {
    expect(at([room, oblongPatch('floor', 5, 5, 2, 2)])).toEqual([{ points: [...room.corners], closed: true }]);
    const lines = at([room, oblongPatch('floor', 12, 12, 5, 5)])!;
    expect(long(lines)).toBeCloseTo(40 + 40 - 12, 1);
    expect([passes(lines, 8, 7), passes(lines, 7, 8), passes(lines, 10, 8), passes(lines, 8, 10), passes(lines, 10, 3)]).toEqual([false, false, false, false, true]);
  });

  it('is the same whatever is laid between the one and the other', () => {
    const [passage, pool] = [oblongPatch('floor', 15, 5, 5, 1), roundPatch('water', 5, 30, 3)], layers = pieceOf({ ...NOTHING, patches: [room, pool, passage] }, box(-10, -10, 40, 40)).layers();
    const lines = layers.flatMap(({ kind, ends }) => (kind === 'floor' ? ends! : []));
    expect(layers.map(({ kind }) => kind)).toEqual(['grass', 'floor', 'water', 'floor']);
    expect([lines.length, long(lines), passes(lines, 10, 5)]).toEqual([2, 60, false]);
  });

  it('is all along the outlines of the ground, also where a patch of the same kind touches it', () => {
    const ground = grid(20, 20, (x, z) => (x > 12 && z > 12 ? 'floor' : 'grass')), layers = pieceOf({ ...NOTHING, grid: ground, patches: [room] }, box(-10, -10, 40, 40)).layers();
    expect(layers.map(({ kind, over, ends }) => [kind, over, ends])).toEqual([['grass', false, null], ['floor', false, null], ['floor', true, null]]);
  });
});

describe('a land that has changed', () => {
  const wall: Built = { kind: 'wall', x: 10, z: 20, turn: 0, halfX: 4, halfZ: 3 }, tree = { x: 50, z: 50, r: 2 };
  const land: Land = { ...NOTHING, grid: grid(5, 5, () => 'rock'), patches: [roundPatch('water', 90, 90, 4)], trees: [tree], ways: [{ line: [[0, 0], [20, 0]], half: 3 }], built: [wall] };

  it('is another one where something has come, gone or moved, and as far round it as a piece looks', () => {
    expect(changedIn(land, land)).toEqual([]);
    expect(changedIn(land, { ...land, trees: [] })).toEqual([box(33, 33, 67, 67)]); // (another may stand for its part of the wood now)
    expect(changedIn({ ...land, built: [] }, land)).toEqual([box(2, 12, 18, 28)]);
    expect(changedIn(land, { ...land, built: [{ ...wall, x: 30 }] })).toEqual([box(22, 12, 38, 28), box(2, 12, 18, 28)]);
    expect(changedIn(land, { ...land, ways: [], patches: [] })).toEqual([box(83, 83, 97, 97), box(-6, -6, 26, 6)]);
    expect(changedIn({ ...land, built: [] }, land, 8)).toEqual([box(-3, 7, 23, 33)]);
  });

  it('tells the same as before on every piece that none of that comes to', () => {
    const dice = mulberry32(11), spot = () => ({ x: dice() * 100, z: dice() * 100 });
    const scattered = (): Land => ({
      ...NOTHING, trees: Array.from({ length: 150 }, () => ({ ...spot(), r: 1 + dice() })), patches: Array.from({ length: 6 }, () => { const { x, z } = spot(); return oblongPatch('water', x, z, 3, 2, dice()); }),
      ways: [{ line: [[spot().x, 0], [spot().x, 100]], half: 2 }], built: Array.from({ length: 12 }, (): Built => ({ ...wall, ...spot(), turn: dice() })),
    });
    const told = (one: Land, part: Box, near: number) => {
      const { trees, ways, built, patches, kinds, layers, fewerTrees } = pieceOf(one, part, near);
      return JSON.stringify([trees, ways, built, patches, kinds, layers(), fewerTrees(7), fewerTrees(50)]);
    };
    let same = 0, others = 0;
    for (let go = 0; go < 40; go++) {
      const before = scattered(), without = <T>(all: readonly T[]) => all.filter((_, i) => i !== go % all.length), near = 3 + (go % 3) * 2;
      const after = [{ ...before, trees: without(before.trees) }, { ...before, built: without(before.built) }, { ...before, patches: without(before.patches) }, { ...before, ways: [] }][go % 4];
      const changed = changedIn(before, after, near);
      for (let z = 0; z < 100; z += 10) {
        for (let x = 0; x < 100; x += 10) {
          const part = box(x, z, x + 10, z + 10);
          if (changed.some((one) => meet(one, part))) others++;
          else { same++; expect(told(after, part, near)).toBe(told(before, part, near)); }
        }
      }
    }
    expect(Math.min(same, others)).toBeGreaterThan(300);
  });

  it('is the same for one who made all of it anew', () => {
    expect(changedIn(land, { ...land, trees: [{ ...tree }], built: [{ ...wall }], ways: land.ways.map((way) => ({ ...way })) })).toEqual([]);
  });

  it('is another one altogether if its ground is, whatever stands on it', () => {
    expect(isSameGround(land, { ...land, trees: [], built: [], ways: [], patches: [] })).toBe(true);
    for (const other of [{ grid: grid(5, 5, () => 'rock') }, { grid: undefined }, { beyond: 'none' }, { relief: relief(5, 5, () => 0) }] satisfies Partial<Land>[]) {
      expect(isSameGround(land, { ...land, ...other })).toBe(false);
    }
  });
});

it('knows whether two boxes meet, or come so near', () => {
  const one = box(0, 0, 20, 20);
  expect([meet(one, box(19, 5, 25, 8)), meet(one, box(20, 5, 25, 8)), meet(one, box(22, 5, 25, 8), 3), meet(one, box(24, 5, 27, 8), 3)]).toEqual([true, false, true, false]);
  expect([meet(one, box(5, 22, 8, 25), 3), meet(one, box(5, -9, 8, -4), 3), meet(one, box(5, 5, 6, 6)), meet(box(5, 5, 6, 6), one)]).toEqual([true, false, true, true]);
  expect(boxOfPoints([[3, 9], [-2, 4], [5, 5]])).toEqual(box(-2, 4, 5, 9));
});
