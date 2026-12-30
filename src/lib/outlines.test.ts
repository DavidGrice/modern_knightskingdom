import { describe, expect, it } from 'vitest';
import { linesAt, type Field, type Line } from './outlines';

/** a field a unit a point, from a picture of it: 0 to 9, and a space for nothing */
const field = (...rows: string[]): Field => ({
  x0: 0, y0: 0, step: 1, cols: rows[0].length, rows: rows.length, at: rows.join('').split('').map((c) => (c === ' ' ? NaN : Number(c))),
});
/** how much a closed line goes round, more than nothing where it goes as a clock does (y growing downward) */
const area = ({ points }: Line): number => points.reduce((sum, [x, y], i) => {
  const [nx, ny] = points[(i + 1) % points.length];
  return sum + (x * ny - nx * y) / 2;
}, 0);

describe('linesAt', () => {
  it('goes round what is high as a clock does, halfway between its points and the next', () => {
    const [round, ...more] = linesAt(field('00000', '01110', '01110', '00000'), 0.5);
    expect(more).toEqual([]);
    expect(round.closed).toBe(true);
    expect(area(round)).toBeCloseTo(3 * 2 - 4 / 8, 9); // (it cuts off each of the four corners)
  });

  it('goes the other way round a hollow in it', () => {
    const lines = linesAt(field('000000', '011110', '010110', '011110', '000000'), 0.5);
    expect(lines.map((line) => Math.sign(area(line))).sort()).toEqual([-1, 1]);
    expect(lines.every(({ closed }) => closed)).toBe(true);
  });

  it('is where the height is just that: nearer to the point that is nearer to it', () => {
    const [line] = linesAt({ ...field('08', '08'), x0: 100, y0: 50, step: 4 }, 2);
    expect(line.closed).toBe(false);
    for (const [x] of line.points) expect(x).toBeCloseTo(101, 9);
    expect(line.points.map(([, y]) => y).sort()).toEqual([50, 54]);
  });

  it('has what is higher at its right hand', () => {
    const [west] = linesAt(field('90', '90'), 5), [east] = linesAt(field('09', '09'), 5);
    expect(west.points[0][1]).toBeLessThan(west.points[1][1]); // down the page, the west at its right
    expect(east.points[0][1]).toBeGreaterThan(east.points[1][1]);
  });

  it('joins two corners that lie across from each other where it is high between them, and not where it is low', () => {
    const high = linesAt(field('0000', '0910', '0190', '0000'), 0.6), low = linesAt(field('0000', '0200', '0020', '0000'), 1.1);
    expect(high).toHaveLength(1);
    expect(low).toHaveLength(2);
    expect([...high, ...low].every((line) => line.closed && area(line) > 0)).toBe(true);
    const other = linesAt(field('0000', '0190', '0910', '0000'), 0.6), apart = linesAt(field('0000', '0020', '0200', '0000'), 1.1);
    expect(other).toHaveLength(1);
    expect(apart).toHaveLength(2);
    expect([...other, ...apart].every((line) => line.closed && area(line) > 0)).toBe(true);
  });

  it('ends where the field has a hole, and does not go on past it', () => {
    const lines = linesAt(field('999999', '99  99', '000000'), 5);
    expect(lines.every(({ closed }) => !closed)).toBe(true);
    for (const { points } of lines) for (const [x] of points) expect(x <= 1 || x >= 4).toBe(true);
    expect(lines).toHaveLength(2);
  });

  it('has nothing to say where all of it is high, or none', () => {
    expect(linesAt(field('111', '111'), 0.5)).toEqual([]);
    expect(linesAt(field('111', '111'), 1)).toEqual([]);
    expect(linesAt(field('1'), 0.5)).toEqual([]);
  });
});
