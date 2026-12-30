// The land of a map in squares: which of them are painted, when, and when again.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Built, Box, Land } from '@/lib/land';
import type { MapStyle, Stand } from '@/skins/skin';
import { browserToPaintIn, pen } from '@/testing/pen';
import { cut, squares, wholeDots } from './squares';
import type { Onto } from './stamps';

const meadow = (changes: Partial<Land> = {}): Land => ({ beyond: 'grass', patches: [], trees: [], ways: [], built: [], ...changes });
const house = (x: number, z: number): Built => ({ kind: 'house', x, z, turn: 0, halfX: 3, halfZ: 2 });
const box = (minX: number, minZ: number, wide: number, high = wide): Box => ({ minX, maxX: minX + wide, minZ, maxZ: minZ + high });

/** the squares in the order in which they were painted, by where they begin (metres), how many trees each was told of, and how long it took */
let painted: string[] = [], trees: number[] = [], took = 0, clock = 0;
let stands: Stand[] = [];
const style = {
  land: (_, piece) => { painted.push(`${piece.box.minX} ${piece.box.minZ}`); trees.push(piece.trees.length); clock += took; },
  stands: () => stands,
} as Partial<MapStyle> as MapStyle;
const wrong: string[] = [];
/** how the pen was set that painted last: `x` and `y` in the land are this on the square's own sheet (dots) */
let set: number[] = [];
const onSheet = (x: number, y: number): [number, number] => [set[0] * x + set[4], set[3] * y + set[5]];
beforeAll(() => { browserToPaintIn(wrong, (what, ...args) => { if (what === 'setTransform') set = args as number[]; }); vi.spyOn(performance, 'now').mockImplementation(() => clock); });
afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
beforeEach(() => { [painted, trees, stands, took, wrong.length] = [[], [], [], 0, 0]; });

/** a map of this land with everything in the box painted */
function map(land: Land, all: Box, { dots = 2, spare = 100 } = {}) {
  const on = squares(style, dots, 0.5, spare);
  on.show(land);
  on.paint(all, Infinity);
  return on;
}
const seen = (on: ReturnType<typeof squares>, all: Box): string[] => { const names: string[] = []; on.each(all, (_, left, top) => names.push(`${left} ${top}`)); return names; };
/** the pictures there are of them, by where each begins (metres) */
const pictures = (on: ReturnType<typeof squares>, all: Box) => { const by: Record<string, unknown> = {}; on.each(all, (picture, left, top) => { by[`${left / on.dots} ${top / on.dots}`] = picture; }); return by; };

describe('how large they are', () => {
  // (on a map of much land each is smaller than it could be: what there is to paint goes by the metre as well)
  it.each([[0.36, 64], [0.84, 64], [1.25, 64], [2, 64], [6.4, 32], [41.7, 4]])('at %s dots a metre each is %s m wide, a whole number of dots, near enough to what was asked', (dots, metres) => {
    const on = squares(style, dots, 0.5, 10);
    expect(on.metres).toBe(metres);
    expect(on.side).toBe(Math.round(on.side));
    expect(on.dots * on.metres).toBeCloseTo(on.side, 9);
    expect(Math.abs(on.dots / dots - 1)).toBeLessThan(0.02);
    expect(on.side).toBeLessThan(270);
    if (metres < 64) expect(on.side).toBeGreaterThan(120);
  });

  it('can be said before: so many dots a metre has then, and no other number of them', () => {
    for (let dots = 0.05; dots < 60; dots *= 1.003) {
      const whole = wholeDots(dots);
      expect([wholeDots(whole), squares(style, whole, 0.5, 10).dots]).toEqual([whole, whole]);
      expect(Math.abs(whole / dots - 1)).toBeLessThan(dots < 0.3 ? 0.2 : 0.03);
    }
  });

  it('is at least a dot wide, however small the map', () => expect(squares(style, 0.0001, 0.5, 10).side).toBeGreaterThanOrEqual(1));
});

describe('painting them', () => {
  it('goes from the middle outward, as long as there is time, and at least one at a time', () => {
    const on = squares(style, 2, 0.5, 100), all = box(-96, -96, 192); // (three by three)
    on.show(meadow());
    took = 2;
    expect(on.paint(all, 3)).toBe(true);
    expect(painted).toEqual(['-64 -64', '0 -64'].slice(0, painted.length)); // (all four round the middle are as near)
    expect(painted).toHaveLength(2);
    took = 50;
    on.paint(all, 3);
    expect(painted).toHaveLength(3);
    took = 0;
    on.paint(all, 3);
    expect(painted).toHaveLength(16);
    expect(new Set(painted.slice(0, 4))).toEqual(new Set(['-64 -64', '0 -64', '-64 0', '0 0']));
    expect(new Set(painted).size).toBe(16);
  });

  it('says whether there was anything to paint, and paints nothing twice', () => {
    const on = squares(style, 2, 0.5, 100), all = box(0, 0, 128);
    on.show(meadow());
    took = 1;
    expect([on.paint(all, 0), painted.length]).toEqual([true, 1]);
    expect([on.paint(all, Infinity), painted.length]).toEqual([true, 4]);
    expect([on.paint(all, Infinity), painted.length]).toEqual([false, 4]);
  });

  it('paints one even when there is no time at all, or the map would never be there', () => {
    const on = squares(style, 2, 0.5, 100);
    on.show(meadow());
    on.paint(box(0, 0, 128), -1);
    expect(painted).toHaveLength(1);
  });

  it('tells the painter what there is round each as well, the farther the more land a line takes up, and nothing past that', () => {
    expect([cut(2, 0.5).near, cut(0.36, 0.36).near]).toEqual([4, expect.closeTo(8, 1)]);
    const wood = meadow({ trees: [2, 3.9, 4.1, 7.9, 8.1].map((far) => ({ x: -far, z: 30, r: 0 })) });
    for (const [dots, thin] of [[2, 0.5], [0.36, 0.36]]) { const on = squares(style, dots, thin, 9); on.show(wood); on.paint(box(0, 0, 64), Infinity); }
    expect(trees).toEqual([2, 4]);
  });

  it('paints each on a sheet of its own, from its own corner on', () => {
    const { side } = map(meadow(), box(64, -128, 64));
    expect(painted).toEqual(['64 -128']);
    expect([onSheet(64, -128), onSheet(128, -64)]).toEqual([[0, 0], [side, side]]);
  });

  it('paints nothing before there is a land', () => {
    expect(squares(style, 2, 0.5, 100).paint(box(0, 0, 64), Infinity)).toBe(false);
    expect(painted).toEqual([]);
  });

  it('takes no more than those that the box reaches into', () => {
    map(meadow(), box(1, 1, 62));
    expect(painted).toEqual(['0 0']);
    painted = [];
    map(meadow(), box(0, 0, 64)); // (it ends where the next one begins)
    expect(painted).toEqual(['0 0']);
    painted = [];
    map(meadow(), box(-1, 0, 2, 1));
    expect(painted.sort()).toEqual(['-64 0', '0 0']);
  });
});

describe('when the land has changed', () => {
  it('paints again only where something is another', () => {
    const before = meadow({ built: [house(10, 10), house(200, 200)] }), all = box(-64, -64, 320), on = map(before, all);
    expect(painted).toHaveLength(25);
    painted = [];
    on.show({ ...before, built: [...before.built, house(100, 100)] });
    expect(on.paint(all, Infinity)).toBe(true);
    expect([painted, on.paint(all, Infinity)]).toEqual([['64 64'], false]);
    painted = [];
    on.show(before);
    on.paint(all, Infinity);
    expect(painted).toEqual(['64 64']);
  });

  it('shows what was there until that is painted, so that there is never a gap', () => {
    const before = meadow(), all = box(0, 0, 128), on = map(before, all), was = pictures(on, all);
    on.show({ ...before, built: [house(10, 10), house(100, 10)] });
    expect(pictures(on, all)).toEqual(was);
    on.paint(all, -1);
    const [first] = painted.slice(4), now = pictures(on, all);
    expect(Object.keys(was).filter((name) => now[name] !== was[name])).toEqual([first]);
    on.paint(all, -1);
    expect(Object.keys(was).filter((name) => pictures(on, all)[name] !== was[name]).sort()).toEqual(['0 0', '64 0']);
  });

  it('paints what is not there at all before what has only changed, however near that is', () => {
    const on = map(meadow(), box(0, 0, 128, 64));
    on.show(meadow({ built: [house(100, 30)] })); // (in the middle one of the three)
    painted = [];
    on.paint(box(0, 0, 192, 64), Infinity);
    expect(painted).toEqual(['128 0', '64 0']);
  });

  it('paints again whatever is told of what has changed, though it is not on it itself', () => {
    const before = meadow(), all = box(0, 0, 128, 64), at = (x: number) => ({ ...before, trees: [{ x, z: 30, r: 1 }] }), changed = (dots: number, thin: number, x: number) => {
      const on = squares(style, dots, thin, 9);
      on.show(before);
      on.paint(all, Infinity);
      painted = [];
      on.show(at(x));
      on.paint(all, Infinity);
      return painted.length;
    };
    expect([changed(2, 0.5, 30), changed(2, 0.5, 58), changed(0.36, 0.36, 40)]).toEqual([1, 2, 2]); // (one tree stands for a whole square of a wood, far off)
  });

  it('knows its own land by the ground, whatever has changed on it', () => {
    const land = meadow(), on = squares(style, 2, 0.5, 9), snow = { ...land, beyond: 'snow' as const };
    expect([on.isOf(land), on.isOf(snow)]).toEqual([true, true]); // (there is none yet)
    on.show(land);
    expect([on.isOf(land), on.isOf({ ...land, built: [house(3, 3)] }), on.isOf(snow)]).toEqual([true, true, false]);
  });

  it('paints everything again where the whole land is another', () => {
    const all = box(0, 0, 128), on = map(meadow(), all);
    painted = [];
    on.show({ ...meadow(), beyond: 'snow' });
    expect(seen(on, all)).toEqual([]);
    on.paint(all, Infinity);
    expect(painted).toHaveLength(4);
  });

  it('leaves all as it is when it is shown the same', () => {
    const land = meadow(), all = box(0, 0, 128), on = map(land, all);
    painted = [];
    on.show(land);
    expect([on.paint(all, Infinity), painted]).toEqual([false, []]);
  });
});

describe('what is there to be set down', () => {
  it('tells each square that is painted, and where it begins', () => {
    const on = map(meadow(), box(0, 0, 64)), { side } = on;
    expect(seen(on, box(-64, -64, 192))).toEqual(['0 0']);
    on.paint(box(-64, 0, 1), Infinity);
    expect(seen(on, box(-64, -64, 192))).toEqual([`${-side} 0`, '0 0']);
  });

  const row = (from: number) => box(from, 0, 1), there = (on: ReturnType<typeof squares>, ...from: number[]) => from.filter((one) => seen(on, row(one)).length > 0);

  it('forgets the one that was wanted longest ago', () => {
    const on = map(meadow(), box(0, 0, 192, 64), { spare: 2 });
    expect(painted).toEqual(['64 0', '0 0', '128 0']);
    on.paint(row(64), Infinity); // (which is wanted again, so the oldest is the next)
    painted = [];
    on.paint(row(192), Infinity);
    expect(painted).toEqual(['192 0']);
    expect(there(on, 0, 64, 128, 192)).toEqual([64, 128, 192]);
  });

  it('never forgets what is wanted now, however much that is, or it would be painted without end', () => {
    const all = box(0, 0, 640), on = map(meadow(), all, { spare: 1 }); // (ten by ten)
    expect(seen(on, all)).toHaveLength(100);
    expect(on.paint(all, Infinity)).toBe(false);
    on.paint(row(0), Infinity);
    expect(seen(on, all)).toHaveLength(2);
  });

});

describe('what stands up on them', () => {
  /** what is set down of it, each by its name, where its upper left corner is and how wide it is (dots); the first is at the bottom */
  function setUp(on: ReturnType<typeof squares>, all: Box, onto: Onto = (x, z) => [x * on.dots, z * on.dots], times?: number) {
    const down: [name: string, left: number, top: number, wide: number][] = [], { g } = pen((what, ...args) => {
      if (what !== 'drawImage') return;
      const [one, left, top, wide] = args as [HTMLCanvasElement, number, number, number?];
      down.push([names.get(one) ?? '?', left, top, wide ?? one.width]);
    }, wrong);
    on.standUp(g, all, onto, times);
    return down;
  }
  /** the pictures by the name of what is on them, and how often one was painted */
  const names = new Map<unknown, string>();
  let made: string[] = [];
  beforeEach(() => { names.clear(); made = []; });
  const upright = { ...style, stand: (g, picture) => { names.set(g.canvas, picture); made.push(picture); } } as MapStyle;
  const wood = (all: Box, on = squares(upright, 2, 0.5, 100)) => { on.show(meadow()); on.paint(all, Infinity); return on; };

  it('stands on one square and no more where it is near an edge: on that which has its foot', () => {
    stands = [{ x: 63.9, z: 5, picture: 'oak', size: 4 }, { x: 64, z: 5, picture: 'fir', size: 4 }, { x: -2, z: 5, picture: 'house', size: 4 }];
    const all = box(0, 0, 128, 64);
    expect(setUp(wood(all), all).map(([name]) => name)).toEqual(['oak', 'fir']);
  });

  it('has its foot where it is told, the nearer over the farther, and each picture is painted once', () => {
    stands = [{ x: 30, z: 40, picture: 'oak', size: 5 }, { x: 50, z: 20, picture: 'oak', size: 5 }, { x: 10, z: 30.3, picture: 'fir', size: 4 }];
    const all = box(0, 0, 64), on = wood(all);
    // (a picture is twice as wide as it is large, and its foot is 1.7 times that below its upper edge: whole dots, or it would be smeared)
    expect(setUp(on, all)).toEqual([['oak', 90, 23, 20], ['fir', 12, 47, 16], ['oak', 50, 63, 20]]);
    expect(setUp(on, all, (x, z) => [-x, -z]).map(([, , top]) => top)).toEqual([-57, -44, -37]); // (seen from the other side)
    expect(made.sort()).toEqual(['fir', 'oak']);
  });

  it('is as many times as large as the land under it is, while one comes nearer', () => {
    stands = [{ x: 30, z: 40, picture: 'oak', size: 5 }];
    const all = box(0, 0, 64);
    expect(setUp(wood(all), all, (x, z) => [x * 3, z * 3], 1.5)).toEqual([['oak', 75, 94.5, 30]]);
  });

  it('is asked whether it can be seen, with how far it reaches, and left out if not', () => {
    stands = [{ x: 30, z: 40, picture: 'oak', size: 5 }, { x: 50, z: 20, picture: 'fir', size: 10 }];
    const all = box(0, 0, 64), asked: number[] = [];
    expect(setUp(wood(all), all, (x, z, reaches = 0) => { asked.push(reaches); return x > 40 ? [x, z] : null; }).map(([name]) => name)).toEqual(['fir']);
    expect(asked).toEqual([8.5, 17]);
  });

  it('is nothing in a style that draws all of it on the land', () => {
    stands = [{ x: 30, z: 40, picture: 'oak', size: 5 }];
    expect(setUp(map(meadow(), box(0, 0, 64)), box(0, 0, 64))).toEqual([]);
  });
});
