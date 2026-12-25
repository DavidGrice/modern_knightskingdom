import { describe, expect, it } from 'vitest';
import { doorShape, EMBLEM } from './view';

describe('how the front door folds', () => {
  it('has the menu beside the emblem in a window that is wide and high enough, else under it, or the emblem at the left', () => {
    const fold = (width: number, height: number, rem: number) => doorShape(width, height, rem).fold;
    expect(fold(1600, 900, 16)).toBe('wide');
    expect(fold(1024, 768, 14)).toBe('wide');
    expect(fold(3440, 1440, 24)).toBe('wide');
    expect(fold(844, 390, 16)).toBe('low');
    expect(fold(1280, 560, 14)).toBe('low'); // (wide enough, but not high enough for the name and the menu under it)
    expect(fold(390, 844, 16)).toBe('tall');
    // with very large words a window has room for as little as a smaller one
    expect(fold(1600, 900, 30)).toBe('low');
    expect(fold(1180, 1000, 24)).toBe('low');
    expect(fold(820, 1180, 24)).toBe('tall');
  });

  it('is measured on a sheet of 1600 x 900: a pixel is a unit there, and the emblem 450 from the right edge', () => {
    const sheet = { fold: 'wide', foot: 900, over: 0, view: { w: 1600, h: 900, cx: expect.closeTo(1150, 0), cy: 400, page: 660 } };
    expect(doorShape(1600, 900, 16)).toEqual({ ...sheet, unit: 1 });
    expect(doorShape(3200, 1800, 32)).toEqual({ ...sheet, unit: 2 });
  });

  it('puts the emblem of a very wide window about in the middle of what is beside the menu', () => {
    const { view: { w, cx, page } } = doorShape(3440, 1440, 24);
    expect((cx - page) / (w - page)).toBeCloseTo(.521, 9);
  });

  it('has the name of an upright window under the notch, and the emblem under the name', () => {
    const plain = doorShape(390, 844, 16), notched = doorShape(390, 844, 16, 59);
    expect([plain.over, notched.over]).toEqual([22, 59]);
    const top = ({ unit, view: { cy } }: typeof plain) => (cy - EMBLEM) * unit;
    expect([top(plain), top(notched)]).toEqual([expect.closeTo(168, 6), expect.closeTo(205, 6)]);
    expect(doorShape(820, 1180, 16).over).toBeCloseTo(45.1, 6); // (a tablet: clear of the stitches round the edge)
    expect(doorShape(844, 390, 16, 59)).toEqual(doorShape(844, 390, 16)); // (sideways it is at the side: door.css)
  });

  it('keeps the emblem in the window and out of the menu in windows of every shape, even in one not laid out yet', () => {
    for (const width of [0, 320, 390, 667, 820, 1024, 1366, 1920, 2560, 3840]) {
      for (const height of [0, 320, 375, 568, 768, 844, 1080, 1440, 2160]) {
        for (const rem of [14, 16, 22, 32]) {
          const { fold, unit, foot, over, view: { w, h, cx, cy, page } } = doorShape(width, height, rem), what = `${width} x ${height} at ${rem}: ${fold}`;
          const across = Math.max(width, 200), up = Math.max(height, 200);
          expect(w * unit, what).toBeCloseTo(across, 6);
          expect(h * unit, what).toBeCloseTo(up, 6);
          expect(cx - EMBLEM * .85, what).toBeGreaterThanOrEqual(fold === 'low' ? -90 : page - 1e-9); // (sideways it may go over the left edge a little)
          expect(cx + EMBLEM * .85, what).toBeLessThanOrEqual(fold === 'low' ? w * 1.3 : w);
          expect(cy, what).toBeGreaterThan(0);
          expect(foot, what).toBeGreaterThan(cy);
          if (fold === 'tall') {
            expect((cy - EMBLEM) * unit, what).toBeGreaterThanOrEqual(over + 9 * rem); // under the name
            expect(cy + EMBLEM - foot, what).toBeLessThan(EMBLEM * .2); // no more than its rim behind the menu
            expect(2 * EMBLEM * unit, what).toBeGreaterThan(Math.min(across * .84, up * .28)); // and never tiny
          } else expect(foot, what).toBeCloseTo(h, 6);
          expect(page > 0, what).toBe(fold === 'wide');
        }
      }
    }
  });
});
