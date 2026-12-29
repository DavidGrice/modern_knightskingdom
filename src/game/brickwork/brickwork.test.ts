// Bricks laid by code: every stud covered once, nothing hollow that is not to be, and as solid as the bricks are.
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import type { Brick } from '../data/builds';
import { measured } from '../data/modelSizes';
import { roomFor, topUnder } from '../solidGeometry';
import { BRICK, BRICKS, heap, lay, moved, pile, PLATES, small, studsUnder as cellsUnder, TILES, type Area } from './lay';
import { floorsOf, solidsOf } from './solid';
import { studsOn } from './studs';
import { hipHigh, hipRoof, tree } from './things';

/** the studs a brick covers, each a word of its own */
const studsUnder = (brick: Brick) => cellsUnder(brick).map((stud) => stud.join(' '));
const GREY = ['#888888'], STUD = 8 * UNIT, PLATE = 3.2 * UNIT;

describe('a course of bricks', () => {
  const area: Area = { x: -7, z: 3, w: 23, d: 17 }, round = (x: number, z: number) => Math.hypot(x - 4, z - 11) < 8;

  it.each([['bricks', BRICKS], ['plates', PLATES], ['tiles', TILES]] as const)('covers every stud it is to, once, and no other: of %s', (_, box) => {
    const studs = lay(box, area, 0, GREY, mulberry32(1), round).flatMap(studsUnder), wanted: string[] = [];
    for (let z = 3; z < 20; z++) for (let x = -7; x < 16; x++) if (round(x, z)) wanted.push(`${x} ${z}`);
    expect(studs.toSorted()).toEqual(wanted.toSorted());
  });

  it('is laid of no larger bricks than it is told', () => {
    const box = small(BRICKS, 8, 2);
    expect(box.length).toBeGreaterThan(3);
    for (const { w, d } of box) expect([w * d <= 8, Math.min(w, d) <= 2]).toEqual([true, true]);
  });

  it('is the same every time, for the same seed', () => {
    const once = (seed: number) => lay(BRICKS, area, 0, ['#111111', '#222222'], mulberry32(seed));
    expect(once(4)).toEqual(once(4));
    expect(once(4)).not.toEqual(once(5));
  });
});

describe('a heap of bricks', () => {
  it('is hollow where nobody can see it, and shut on every side', () => {
    const bricks = heap(BRICKS, { x: 0, z: 0, w: 9, d: 7 }, 0, 4, GREY, mulberry32(2), () => true);
    const inEach = [0, 1, 2, 3].map((course) => bricks.filter(({ at }) => at[1] === course * BRICK).flatMap(studsUnder).length);
    expect(inEach).toEqual([63, 63 - 5 * 3, 63 - 5 * 3, 63]);
  });

  it('has something under whatever is seen of it, where it narrows', () => {
    const bricks = heap(BRICKS, { x: -5, z: -5, w: 10, d: 10 }, 0, 4, GREY, mulberry32(2), (x, y, z) => Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5)) < 5 - y * 2 + (y === 3 ? 4 : 0));
    const at = [0, 1, 2, 3].map((course) => new Set(bricks.filter((one) => one.at[1] === course * BRICK).flatMap(studsUnder)));
    for (const stud of at[2]) expect(at[1].has(stud)).toBe(true);
  });

  it('may have other colours in each course', () => {
    const bricks = heap(BRICKS, { x: 0, z: 0, w: 4, d: 4 }, 2, 2, (course) => [course ? '#222222' : '#111111'], mulberry32(2), () => true);
    expect(new Set(bricks.map(({ at, colour }) => `${at[1]} ${colour}`))).toEqual(new Set(['2 #111111', '5 #222222']));
  });

  it('leaves out what nothing would hold', () => {
    // a stem of four studs under a wide course: whatever does not reach over the stem would fall
    const wide = heap(BRICKS, { x: -6, z: -6, w: 12, d: 12 }, 0, 2, GREY, mulberry32(2), (x, y, z) => y === 1 || Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5)) < 1);
    const stem = new Set(wide.filter(({ at }) => !at[1]).flatMap(studsUnder)), over = wide.filter(({ at }) => at[1]);
    expect(over.length).toBeGreaterThan(0);
    for (const one of over) expect(studsUnder(one).some((stud) => stem.has(stud))).toBe(true);
  });
});

describe('the studs one sees', () => {
  const wide: Brick = { what: 'basic/18_l300800', at: [0, 0, 0], colour: '#888888' };

  it('are all of a brick that nothing stands on, at its top', () => {
    const studs = studsOn([wide]), [w, h, d] = measured(wide.what);
    expect(studs).toHaveLength(Math.round(w * d / 64));
    for (const { y, colour } of studs) expect([y, colour]).toEqual([expect.closeTo(h * UNIT, 6), '#888888']);
  });

  it('are not those that something stands on, nor any of a tile', () => {
    const one: Brick = { what: 'basic/00_l300500', at: [studsOn([wide])[0].x / STUD, BRICK, studsOn([wide])[0].z / STUD], colour: '#888888' };
    expect(studsOn([wide, one])).toHaveLength(studsOn([wide]).length); // (one is under it, and it has one itself)
    expect(studsOn([{ what: 'tiles/00_l307000', at: [0, 0, 0], colour: '#888888' }])).toEqual([]);
  });
});

describe('what is solid of bricks', () => {
  const wall = heap(BRICKS, { x: -30, z: -1, w: 60, d: 2 }, 0, 6, GREY, mulberry32(3), () => true), solids = solidsOf(wall, { x: 1000, y: 5, z: 1000 });
  const body = { r: 0.38, low: 5.55, high: 6.75 };

  it('is the wall they make, wherever it is put', () => {
    for (let x = -30; x <= 30; x += 0.7) {
      expect(roomFor(solids, [], 1000 + x * STUD, 1000, body)).toBe(false);
      expect(roomFor(solids, [], 1000 + x * STUD, 1000 + STUD + 0.39, body)).toBe(true);
    }
    expect(topUnder(solids, 1000, 1000, 0, Infinity)).toBeCloseTo(5 + 6 * BRICK * PLATE, 6);
  });

  it('is told in few blocks, not brick by brick', () => {
    expect(solids.reduce((sum, { shape }) => sum + shape.blocks.length, 0)).toBeLessThanOrEqual(8);
  });

  it('is not a floor, which is ground', () => {
    const floor = lay(PLATES, { x: -10, z: -10, w: 20, d: 20 }, -0.5, GREY, mulberry32(3));
    expect(solidsOf([...floor, ...moved(pile('basic/00_l300500', 0.5, 0.5, 0, 1, '#888888'), 0, 0.5, 0)], { x: 0, z: 0 })).toHaveLength(1);
    const found = floorsOf([...floor, ...wall]), area = found.reduce((sum, { x0, z0, x1, z1 }) => sum + (x1 - x0) * (z1 - z0), 0);
    expect(area).toBeCloseTo((20 * STUD) ** 2, 4);
    for (const { y } of found) expect(y).toBeCloseTo(PLATE / 2, 6);
  });
});

describe('a tree', () => {
  it('carries its crown on its trunk, as broad as it is told', () => {
    const LEAF = '#1f7a34', bricks = tree(5, 5.5, '#5c3919', [LEAF], mulberry32(6)), crown = bricks.filter(({ colour }) => colour === LEAF);
    const top = Math.max(...bricks.filter(({ colour }) => colour !== LEAF).map(({ at }) => at[1])) + BRICK;
    expect(Math.min(...crown.map(({ at }) => at[1]))).toBe(top);
    const across = crown.flatMap((brick) => cellsUnder(brick)).map(([x]) => x);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(9);
  });
});

describe('a roof that rises from all four sides', () => {
  it.each([[24, 24], [12, 10], [6, 6]])('of %i by %i studs covers its rim, is the same on both sides, and as high as it says', (w, d) => {
    const bricks = hipRoof(w, d, '#1d49a8');
    const rim = bricks.filter(({ at }) => at[1] === 0).flatMap(studsUnder);
    expect(new Set(rim).size).toBe(rim.length);
    expect(rim).toHaveLength(w * d - (w - 6) * (d - 6));
    expect(Math.max(...bricks.map(({ what, at }) => at[1] + measured(what)[1] / 3.2))).toBeCloseTo(hipHigh(w, d), 1);
  });
});
