import { describe, expect, it } from 'vitest';
import { hudShape } from './folds';

/** the windows people have, in rem as the kit's root size makes them (kit.css) */
const LARGE = [115.5, 64.9], DESKTOP = [100, 56.25], LAPTOP = [90.9, 51.1], OLD = [73, 54.9];

describe('the shape of what one sees while one plays', () => {
  it('leaves an open window its room on a desktop screen, everything as large as it is drawn or next to it', () => {
    expect(hudShape(LARGE[0], LARGE[1], false)).toEqual({ fold: 'wide', small: false, shrink: 1 });
    const { fold, small, shrink } = hudShape(DESKTOP[0], DESKTOP[1], false);
    expect([fold, small]).toEqual(['wide', false]);
    expect(shrink).toBeCloseTo(0.97, 2);
  });

  it('is closer on a laptop, and smaller the less room there is beside the belt', () => {
    const laptop = hudShape(LAPTOP[0], LAPTOP[1], false), old = hudShape(OLD[0], OLD[1], false);
    expect([laptop.fold, old.fold, laptop.small, old.small]).toEqual(['close', 'close', false, false]);
    expect(laptop.shrink).toBeCloseTo(0.86, 2);
    expect(old.shrink).toBeCloseTo(0.64, 2);
  });

  it('never lets the player reach the belt: half the window holds them, a gap and half a full belt', () => {
    for (let across = 68; across < 140; across += 0.5) {
      const { shrink } = hudShape(across, 60, false);
      expect(40.55 * shrink + 10.6, `${across} rem`).toBeLessThanOrEqual(across / 2 + 1e-9);
    }
  });

  it('knows a phone held sideways from one held upright', () => {
    expect(hudShape(52.75, 24.4, true)).toEqual({ fold: 'low', small: true, shrink: 0.5 });
    expect(hudShape(24.4, 52.75, true)).toEqual({ fold: 'tall', small: true, shrink: 0.5 });
  });

  it('does as on a phone in any window as small, whatever they play with', () => {
    const small = hudShape(57, 43, false); // 800 x 600
    expect([small.fold, small.small]).toEqual(['low', true]);
    expect(small.shrink).toBeCloseTo(0.72, 2);
    expect(hudShape(120, 28, false)).toEqual({ fold: 'low', small: true, shrink: 0.5 }); // wide, but no higher than a phone
    expect(hudShape(40, 60, false).fold).toBe('tall');
    expect([[68, 32], [67.9, 32], [68, 31.9]].map(([across, up]) => hudShape(across, up, false).small)).toEqual([false, true, true]);
  });

  it('does so wherever one plays by touch, however large the tablet: the controls stand on the lower edge', () => {
    expect(hudShape(64, 48, true)).toEqual({ fold: 'low', small: true, shrink: 0.8 });
    expect(hudShape(48, 64, true)).toEqual({ fold: 'tall', small: true, shrink: 0.8 });
    expect(hudShape(100, 60, true)).toEqual({ fold: 'low', small: true, shrink: 0.8 });
  });
});
