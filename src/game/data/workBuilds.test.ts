// Where the people of a homestead work: that it is laid as bricks are, and what one can do there.
import { describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { frameOf } from '../playerPhysics/body';
import { roomFor, solidAt } from '../solidGeometry';
import { BUILDABLE_BY_ID, sizeFor } from './buildables';
import { layOut, type Build } from './builds';
import { shapeFrom, shapeOf, turned, type Block } from './shapes';
import { COUNTER, fieldAt, HEARTH, MARKET_STALL, RIPE, SMITHY, wheatStage } from './workBuilds';

const STAGES = Array.from({ length: RIPE + 1 }, (_, stage) => stage);
const ALL: Record<string, Build> = {
  forge: SMITHY, market_stall: MARKET_STALL, ...Object.fromEntries(STAGES.map((stage) => [`a field at ${stage}`, fieldAt(stage)])),
};
/** the ground each took before it was laid of bricks: what was built beside it stands on the rest */
const BEFORE = { forge: [4, 4], market_stall: [2.6, 1.8], farmplot: [2, 2], weapons_rack: [1.9, 0.6], torch: [0.7, 0.7] };

describe('where people work', () => {
  it('is laid as bricks are: none is in another, none hangs in the air, and each has its colour', () => {
    for (const [id, build] of Object.entries(ALL)) {
      expect([clashes(build.of), falling(build.of)], id).toEqual([[], []]);
      // (what stands about is as the original paints it)
      expect(build.of.filter(({ what, colour }) => !colour && !what.startsWith('scenery/')), id).toEqual([]);
      expect(build.of.length, id).toBeLessThan(140);
    }
  });

  it('takes no more ground than it did, and catches nobody', () => {
    for (const [id, [w, d]] of Object.entries(BEFORE)) {
      const { size } = BUILDABLE_BY_ID[id];
      expect([size[0] <= w, size[2] <= d], id).toEqual([true, true]);
      expect(trapsIn(shapeOf(id)), id).toEqual([]);
    }
  });

  it('has its fire on the coals, under the arch, and a hood that falls to the front', () => {
    const { bricks } = layOut(SMITHY), [x, y, z] = HEARTH;
    const coals = bricks.filter(({ what, y: up }) => what === 'cylindrical/04_l614100' && Math.abs(up + 0.14 - y) < 0.001);
    expect(coals).toHaveLength(18);
    const mean = (of: number[]) => of.reduce((sum, v) => sum + v, 0) / of.length;
    expect([mean(coals.map((c) => c.x)), mean(coals.map((c) => c.z))]).toEqual([expect.closeTo(x, 6), expect.closeTo(z, 6)]);
    // (over the highest of its flames: Workplaces.tsx)
    const [arch, ...more] = bricks.filter(({ what }) => what === 'arches/08_l345500');
    expect([more.length, arch.y > y + 0.6]).toEqual([0, true]);
    // (this slope falls to the left as it is, and a quarter turn takes that to the front)
    const hood = bricks.filter(({ what, z: at }) => what === 'wedge/14_l303900' && at > z);
    expect(hood.map(({ yaw }) => yaw)).toEqual(Array(4).fill(Math.PI / 2));
  });

  it('lets a merchant stand behind the counter, under the awning, and a customer before it', () => {
    const { r, tall, step } = frameOf(false), stall = [solidAt(shapeOf('market_stall'), { x: 0, z: 0 })], somebody = { r, low: step, high: tall };
    const stands = (x: number, z: number) => roomFor(stall, [], x, z, somebody);
    // (in from the back, along behind the counter, out at the right, and up to it in front; but not through it, nor the barrel)
    expect([-1.3, -0.9, -0.3, 0.1].map((z) => stands(0.1, z))).toEqual([true, true, true, true]);
    expect([0.4, 0.9, 1.4].map((x) => stands(x, 0))).toEqual([true, true, true]);
    expect([stands(0, 1.3), stands(0, 0.6), stands(-0.7, -0.2)]).toEqual([true, false, false]);
    expect(COUNTER).toBeCloseTo(0.84, 9);
    expect(shapeOf('market_stall').blocks.filter(([, y0, , , y1]) => y0 < COUNTER - 0.01 && Math.abs(y1 - COUNTER) < 0.01).length).toBeGreaterThan(0);
  });

  it('has a way out of the stall whatever is built right behind it', () => {
    const [wide, , deep] = BUILDABLE_BY_ID.market_stall.size;
    const behind = (other: string, quarters: number, aside: number): Block[] => {
      const [w, d] = sizeFor(other, quarters), x = aside - wide / 2 + w / 2, z = -(deep + d) / 2;
      return shapeOf(other).blocks.map((block) => {
        const [x0, y0, z0, x1, y1, z1] = turned(block, quarters);
        return [x0 + x, y0, z0 + z, x1 + x, y1, z1 + z];
      });
    };
    for (const other of ['market_stall', 'forge', 'storehouse', 'stable', 'stonewall', 'palisade']) for (const quarters of [0, 1, 2]) for (const aside of [-2, 0]) {
      expect(trapsIn(shapeFrom([...shapeOf('market_stall').blocks, ...behind(other, quarters, aside)])), `${other} ${quarters} ${aside}`).toEqual([]);
    }
  });

  it('grows wheat step by step, from nothing to ripe', () => {
    const all = 120;
    expect([undefined, 120, 81, 79, 41, 39, 1, 0, -3].map((left) => wheatStage(left, all))).toEqual([0, 1, 1, 2, 2, 3, 3, RIPE, RIPE]);
    // (what it still needs may be more than it takes now: one learned something that quickens it meanwhile)
    expect(wheatStage(150, all)).toBe(1);
    const high = STAGES.map((stage) => layOut(fieldAt(stage)).size[1]);
    expect(high).toEqual([...high].sort((a, b) => a - b));
    expect(new Set(STAGES.map((stage) => JSON.stringify(fieldAt(stage).of))).size).toBe(STAGES.length);
    // the ground it stands in is always the same, and the ripe field has every model of the others (Workplaces.tsx)
    const models = (stage: number) => new Set(fieldAt(stage).of.map(({ what }) => what));
    for (const stage of STAGES) {
      expect(fieldAt(stage).of.slice(0, fieldAt(0).of.length)).toEqual(fieldAt(0).of);
      expect([...models(stage)].filter((what) => !models(RIPE).has(what))).toEqual([]);
    }
  });
});
