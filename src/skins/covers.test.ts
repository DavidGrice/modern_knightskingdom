import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { browserToPaintIn, pen } from '@/testing/pen';
import { SKINS } from './rows';
import type { Skin } from './skin';
import { castle, curve, round, TURN } from './paint';
import { distance, pour, REACH } from './chrome/metal';
import { doorShape } from './view';

/** windows of every shape: a desk, a laptop, an old square screen, a very wide one, a phone upright and sideways, and one that
 *  is not laid out yet */
const WINDOWS = [[1600, 900], [1366, 640], [1024, 768], [3440, 1440], [390, 844], [844, 390], [0, 0]] as const;
const wrong: string[] = [];
beforeAll(() => browserToPaintIn(wrong));
afterAll(() => vi.unstubAllGlobals());

describe.each(SKINS.map(({ id }) => id))('the cover of %s', (id) => {
  it('is painted in windows of every shape, and leaves the pen as it was', async () => {
    const { default: skin }: { default: Skin } = await import(`./${id}/index.ts`);
    for (const [width, height] of WINDOWS) {
      const paper = pen();
      skin.cover(paper.g, doorShape(width, height, 16).view);
      expect([...new Set([...paper.wrong, ...wrong])], `${width} x ${height}`).toEqual([]);
      expect(paper.depth()).toBe(0);
      const strokes = [...paper.calls.values()].reduce((sum, times) => sum + times, 0);
      expect(strokes).toBeGreaterThan(200);
      expect(strokes, 'too much to paint in one go').toBeLessThan(60_000);
    }
  });

  it('is the same picture every time: what looks thrown is thrown with the same dice', async () => {
    const { default: skin }: { default: Skin } = await import(`./${id}/index.ts`);
    const dice = vi.spyOn(Math, 'random');
    const strokes = () => { const { g, calls } = pen(); skin.cover(g, doorShape(1600, 900, 16).view); return [...calls]; };
    expect(strokes()).toEqual(strokes());
    expect(dice).not.toHaveBeenCalled();
    dice.mockRestore();
  });
});

describe('what the painters have in common', () => {
  it('draws a smooth line through all of its points', () => {
    const points = [[0, 0], [10, 5], [20, -5], [30, 0]] as const, line = curve(points);
    expect(line).toHaveLength(3 * 12 + 1);
    points.forEach((point, i) => expect(line[i * 12]).toEqual([...point]));
    // no corner: from one short step to the next it never turns far
    for (let i = 2; i < line.length; i++) {
      const [a, b, c] = [line[i - 2], line[i - 1], line[i]];
      const turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
      expect(Math.abs(turn)).toBeLessThan(.35);
    }
  });

  it('goes all the way round once', () => {
    const angles: number[] = [];
    round(8, (angle) => angles.push(angle), .1);
    expect(angles).toHaveLength(8);
    expect(angles[0]).toBe(.1);
    expect(angles[7]).toBeCloseTo(.1 + TURN * 7 / 8);
  });

  it('draws one castle for all', () => expect(castle()).toBe(castle()));
});

describe('the liquid metal', () => {
  it('is a ring with drops round it: metal on its line, none in its middle or well outside of it', () => {
    expect(distance(-322, 0)).toBeLessThan(0);
    expect(distance(0, 322)).toBeLessThan(0);
    expect(distance(0, 0)).toBeGreaterThan(200);
    expect(distance(-486, 0)).toBeLessThan(0); // a drop beside it
    expect(distance(-486, 60)).toBeGreaterThan(5); // and nothing under that
  });

  it('is poured where the metal is, solid within and see-through outside of it', () => {
    const { left, top, wide, high } = REACH, pixels = new Uint8ClampedArray(wide * high * 4);
    pour(pixels);
    const at = (x: number, y: number) => [...pixels.slice(((y - top) * wide + x - left) * 4, ((y - top) * wide + x - left) * 4 + 4)];
    expect(at(-322, 0)[3]).toBe(255);
    expect(at(0, 0)).toEqual([0, 0, 0, 0]);
    // it mirrors a room: bright and dark lie close together on it
    const greys = Array.from({ length: 60 }, (_, i) => at(-350 + i, 40)).filter(([, , , a]) => a === 255).map(([r, g, b]) => (r + g + b) / 3);
    expect(Math.max(...greys) - Math.min(...greys)).toBeGreaterThan(120);
  });
});
