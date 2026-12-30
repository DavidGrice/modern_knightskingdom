// What figures carry and hold that is laid of bricks: that it is laid as bricks are, and small enough for a hand or a back.
import { describe, expect, it } from 'vitest';
import { UNIT } from '@/lib/scale';
import { clashes, falling } from '@/testing/bricks';
import { layOut } from './builds';
import { CARRIERS, IN_A_SACK, LOADS, MALLET, REEL, WHEEL } from './gearBuilds';

const inUnits = (build: Parameters<typeof layOut>[0]) => layOut(build).size.map((n) => n / UNIT);

describe('what is carried and held', () => {
  it('is laid as bricks are: none is in another, none hangs in the air, and each has its color', () => {
    const all = { ...Object.fromEntries(Object.entries(LOADS).map(([id, { build }]) => [id, build])), sack: IN_A_SACK.build, ...CARRIERS, WHEEL, MALLET, REEL };
    for (const [id, { of }] of Object.entries(all)) {
      expect([clashes(of), falling(of), of.filter(({ colour }) => !colour)], id).toEqual([[], [], []]);
      expect(of.length, id).toBeLessThan(12);
    }
  });

  it('is no larger than what somebody has in one hand, or on the back', () => {
    // (a figure is 40 high, and its chest 16 wide and 13 high)
    for (const [id, { build }] of Object.entries({ ...LOADS, sack: IN_A_SACK })) {
      const [w, h, d] = inUnits(build);
      expect([Math.min(w, d) <= 16.1, h <= 34, d <= 32.1], id).toEqual([true, true, true]);
    }
    for (const [id, build] of Object.entries(CARRIERS)) {
      const [w, h, d] = inUnits(build);
      expect([w <= 16.1, h <= 21, d <= 8.1], id).toEqual([true, true, true]);
    }
  });
});
