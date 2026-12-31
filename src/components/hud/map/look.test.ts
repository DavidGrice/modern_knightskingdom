// Where one looks on the large map, and how near: the rules of it.
import { describe, expect, it } from 'vitest';
import { between, firstOf, nearer, stepBy, stepsOn, within, type Look, type Table } from './look';

const land = { minX: -200, maxX: 200, minZ: -100, maxZ: 100 };
/** a sheet of 800 x 600 pixels: the land just fits its breadth at two pixels to a metre */
const table = (changes: Partial<Table> = {}): Table => ({ wide: 800, high: 600, pixel: 1, land, ...changes });
const same = (dots: number) => dots;
/** where on the sheet a place in the land is, from its middle (dots) */
const at = ({ x, z, dots }: Look, px: number, pz: number) => [(px - x) * dots, (pz - z) * dots];

describe('the steps by which one gets nearer', () => {
  it('begin with all of the land at once and go on to seven pixels a metre, or a little past that', () => {
    const steps = stepsOn(table(), same);
    expect(steps[0]).toBe(2);
    steps.slice(1).forEach((dots, i) => expect(dots / steps[i]).toBeCloseTo(1.6, 9));
    expect(steps.at(-1)).toBeGreaterThanOrEqual(7);
    expect(steps.at(-2)).toBeLessThan(7);
  });

  it('show all of a land that is higher than wide too, and are as many dots as the screen has to a pixel', () => {
    expect(stepsOn(table({ land: { minX: -100, maxX: 100, minZ: -300, maxZ: 300 } }), same)[0]).toBe(1);
    const fine = stepsOn(table({ wide: 1600, high: 1200, pixel: 2 }), same), coarse = stepsOn(table(), same);
    expect(fine).toEqual(coarse.map((dots) => dots * 2));
  });

  it('are the scales in which the land is painted, and not a little beside them', () => {
    expect(stepsOn(table(), Math.round)).toEqual([2, 3, 5, 8]);
  });

  it('are but one where all of the land is as near as one can look', () => expect(stepsOn(table({ land: { minX: 0, maxX: 80, minZ: 0, maxZ: 60 } }), same)).toEqual([10]));

  it('open the map at two pixels a metre at the least, or as near as there is', () => {
    expect(firstOf([0.6, 1, 1.6, 2.5, 4], table())).toBe(3);
    expect(firstOf([0.6, 1, 1.6, 2.5, 4], table({ pixel: 2 }))).toBe(4);
    expect(firstOf([2, 3.2], table())).toBe(0);
    expect(firstOf([0.6, 1], table())).toBe(1);
  });

  it('are told by which of them is nearest to a scale, where one step is as far as the next', () => {
    expect([0.1, 1.4, 1.42, 2.8, 2.9, 90].map((dots) => stepBy([1, 2, 4], dots))).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('a look', () => {
  it('goes past an edge of the land by a quarter of the sheet at the most', () => {
    const on = table({ land: { minX: -400, maxX: 400, minZ: -300, maxZ: 300 } });
    expect(within({ x: 0, z: 0, dots: 2 }, on)).toEqual({ x: 0, z: 0, dots: 2 });
    expect(within({ x: 390, z: -290, dots: 2 }, on)).toEqual({ x: 300, z: -225, dots: 2 });
    expect(within({ x: -390, z: 290, dots: 2 }, on)).toEqual({ x: -300, z: 225, dots: 2 });
  });

  it('has a land in its middle that there is more than enough room for, each way by itself', () => {
    const on = table({ land: { minX: 100, maxX: 300, minZ: 0, maxZ: 1000 } });
    expect(within({ x: 120, z: 500, dots: 1 }, on)).toEqual({ x: 200, z: 500, dots: 1 });
  });

  it('keeps whatever is at a spot there when it gets nearer', () => {
    const from = { x: 10, z: -20, dots: 2 }, spot = { left: 150, top: -80 }, place = [from.x + spot.left / 2, from.z + spot.top / 2] as const;
    expect(at(nearer(from, 5, spot), ...place)).toEqual([expect.closeTo(150, 9), expect.closeTo(-80, 9)]);
    expect(nearer(from, 5)).toEqual({ ...from, dots: 5 });
  });

  it('keeps it there all the way from one to the other', () => {
    const from = { x: 10, z: -20, dots: 2 }, spot = { left: 150, top: -80 }, to = nearer(from, 5, spot), place = [from.x + 75, from.z - 40] as const;
    let last = 2;
    for (const share of [0.1, 0.4, 0.7, 0.99]) {
      const now = between(from, to, share);
      expect(at(now, ...place)).toEqual([expect.closeTo(150, 6), expect.closeTo(-80, 6)]);
      expect(now.dots).toBeGreaterThan(last);
      last = now.dots;
    }
    expect(between(from, to, 1)).toBe(to);
    expect(between(from, to, 0)).toEqual(from);
  });

  it('goes straight over the land where it gets no nearer', () => expect(between({ x: 0, z: 0, dots: 2 }, { x: 10, z: -40, dots: 2 }, 0.25)).toEqual({ x: 2.5, z: -10, dots: 2 }));
});
