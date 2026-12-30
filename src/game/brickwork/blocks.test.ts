import { describe, expect, it } from 'vitest';
import { measured } from '../data/modelSizes';
import { UNIT } from '@/lib/scale';
import { blocksOf, PLATE, STUD } from './blocks';

const WHAT = 'basic/00_l300500'; // (a brick of one stud, three plates high)

describe('a brick as a block', () => {
  it('is as large as it is, in metres, where it lies by its studs and plates', () => {
    const [wide, high, deep] = measured(WHAT).map((units) => units * UNIT), all = blocksOf([{ what: WHAT, at: [4, 3, -6], colour: '#ff0000' }]);
    const box = all.reduce((one, { x0, y0, z0, x1, y1, z1 }) => ({
      x0: Math.min(one.x0, x0), y0: Math.min(one.y0, y0), z0: Math.min(one.z0, z0), x1: Math.max(one.x1, x1), y1: Math.max(one.y1, y1), z1: Math.max(one.z1, z1),
    }), { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity });
    const near = (value: number) => expect.closeTo(value, 1);
    expect(box).toEqual({
      x0: near(4 * STUD - wide / 2), x1: near(4 * STUD + wide / 2), y0: near(3 * PLATE), y1: near(3 * PLATE + high), z0: near(-6 * STUD - deep / 2), z1: near(-6 * STUD + deep / 2),
    });
    expect(new Set(all.map(({ colour }) => colour))).toEqual(new Set(['#ff0000']));
    expect([STUD, PLATE]).toEqual([expect.closeTo(0.35, 9), expect.closeTo(0.14, 9)]);
  });

  it('is turned with its brick, and has a colour where nobody gave it one', () => {
    const long = 'basic/18_l300800', [wide, , deep] = measured(long), sides = (turn: number) => {
      const all = blocksOf([{ what: long, at: [0, 0, 0], turn }]);
      return [Math.max(...all.map(({ x1 }) => x1)) - Math.min(...all.map(({ x0 }) => x0)), Math.max(...all.map(({ z1 }) => z1)) - Math.min(...all.map(({ z0 }) => z0))];
    };
    expect(Math.abs(wide - deep)).toBeGreaterThan(8);
    expect(sides(1)).toEqual([...sides(0)].reverse().map((side) => expect.closeTo(side, 6)));
    expect(blocksOf([{ what: long, at: [0, 0, 0] }])[0].colour).toMatch(/^#[0-9a-f]{6}$/);
  });
});
