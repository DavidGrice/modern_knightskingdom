// What people set down where they camp: that it is laid as bricks are, and what one can do with it.
import { describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { UNIT } from '@/lib/scale';
import { frameOf } from '../playerPhysics/body';
import { BUILDABLE_BY_ID, sizeFor } from './buildables';
import { layOut, type Build } from './builds';
import { BENCH, BURNT_STORES, BURNT_TENT, CAMPFIRE, HAY_BALE, ridgeTent, ROUND_TENT, SMOKED } from './campBuilds';
import { MADE } from './dressing';
import { measured } from './modelSizes';
import { buildShape, shapeOf, tentShape } from './shapes';

const TENT = ridgeTent();
const ALL: Record<string, Build> = {
  campfire: CAMPFIRE, tent: TENT, 'round tent': ROUND_TENT, bench: BENCH, hay: HAY_BALE, 'burnt tent': BURNT_TENT, 'burnt stores': BURNT_STORES,
};

describe('what is laid of bricks for a camp', () => {
  it('is laid as bricks are: none is in another, none hangs in the air, and each has its colour', () => {
    for (const [id, build] of Object.entries(ALL)) {
      expect([clashes(build.of), falling(build.of)], id).toEqual([[], []]);
      expect(build.of.filter(({ colour }) => !colour), id).toEqual([]);
    }
  });

  it('catches nobody in it', () => {
    for (const [id, build] of Object.entries(ALL)) expect(trapsIn(buildShape(build)), id).toEqual([]);
  });

  it('has a tent of any colour of cloth, and that is made once', () => {
    const cloths = (cloth?: string) => new Set(ridgeTent(cloth).of.map(({ colour }) => colour));
    expect(cloths('#123456')).toContain('#123456');
    expect(cloths('#123456')).not.toContain(TENT.of[0].colour);
    expect(ridgeTent('#123456')).toBe(ridgeTent('#123456'));
    // (a ridge of whole bricks: one that slopes to three sides would leave a notch in it)
    expect(TENT.of.map(({ what }) => what)).not.toContain('wedge/02_l304800');
    // in the smoke the paler strip of it is dark as well
    expect([...cloths(SMOKED)].filter((colour) => cloths().has(colour)).length).toBeLessThan(cloths().size - 1);
  });

  it('is of a size with people: one sits on the bench, and nobody walks up a tent', () => {
    const { step, tall } = frameOf(false);
    expect(MADE.bench[1]).toBeLessThan(0.5);
    expect(MADE.roundTent[1]).toBeGreaterThan(tall * 1.5);
    const steps = tentShape(MADE.tent).blocks.map(([, , , , top]) => top);
    expect(Math.min(...steps, ...steps.slice(1).map((top, i) => top - steps[i]))).toBeGreaterThan(step);
  });

  it('has tents that are open in front and shut behind', () => {
    for (const [id, build] of [['tent', TENT], ['round tent', ROUND_TENT]] as const) {
      const { size: [, , deep], bricks } = layOut(build);
      /** how far in one sees at the height of a child's eyes, from the front, or from the `back` */
      const seen = (from: 1 | -1) => {
        const met = bricks.flatMap(({ what, x, y, z, yaw }) => {
          const [w, h, d] = measured(what).map((v) => v * UNIT), [across, along] = Math.round(yaw / (Math.PI / 2)) % 2 ? [d, w] : [w, d];
          return Math.abs(x) < across / 2 && y < 0.6 && y + h > 0.6 ? [deep / 2 - (z * from + along / 2)] : [];
        });
        return Math.min(deep, ...met);
      };
      expect([seen(1) > deep / 2, seen(-1) < 0.2], id).toEqual([true, true]);
    }
  });

  it('leaves the campfire of a homestead the ground it had, and nobody goes through its flames', () => {
    const [w, h, d] = BUILDABLE_BY_ID.campfire.size, stones = layOut(CAMPFIRE).size;
    expect([stones[0] <= w, stones[1] < h, stones[2] <= d]).toEqual([true, true, true]);
    expect(sizeFor('campfire', 1)).toEqual([2, 2]);
    expect(h).toBeGreaterThan(frameOf(false).step);
    expect(shapeOf('campfire').blocks).toEqual([[-w / 2, 0, -d / 2, w / 2, h, d / 2]]);
  });
});
