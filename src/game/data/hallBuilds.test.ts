// What stands in rooms and halls: that it is laid as bricks are, and what one can do with it.
import { describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { UNIT } from '@/lib/scale';
import { frameOf } from '../playerPhysics/body';
import { solidAt, topUnder } from '../solidGeometry';
import { BUILDABLE_BY_ID } from './buildables';
import { layOut, STUD_UNITS, type Build } from './builds';
import { MADE } from './dressing';
import * as HALL from './hallBuilds';
import { buildShape } from './shapes';

const { railOf, ...one } = HALL;
const ALL: Record<string, Build> = { ...one, 'short rail': railOf(4), 'long rail': railOf(5) };

describe('what is laid of bricks for rooms and halls', () => {
  it('is laid as bricks are: none is in another, none hangs in the air, and each has its colour', () => {
    for (const [id, build] of Object.entries(ALL)) {
      expect([clashes(build.of), falling(build.of)], id).toEqual([[], []]);
      expect(build.of.filter(({ colour }) => !colour), id).toEqual([]);
    }
  });

  it('catches nobody in it', () => {
    for (const [id, build] of Object.entries(ALL)) expect(trapsIn(buildShape(build)), id).toEqual([]);
  });

  it('has no hole in what one stands on or eats at', () => {
    const STUD = STUD_UNITS * UNIT;
    for (const id of ['TABLE', 'DAIS', 'HALL_FLOOR', 'SILL'] as const) {
      const build = HALL[id], { size: [w, h, d] } = layOut(build), solid = [solidAt(buildShape(build), { x: 0, z: 0 })];
      for (let x = STUD / 2; x < w; x += STUD) for (let z = STUD / 2; z < d; z += STUD) {
        expect(topUnder(solid, x - w / 2, z - d / 2, 0, h + 1), `${id} at ${x}, ${z}`).toBeCloseTo(h, 2);
      }
    }
  });

  it('is of a size with people: one steps onto a floor or a dais, and nobody steps over the wall of a ring or sees over it', () => {
    const { step, tall } = frameOf(false);
    for (const floor of ['dais', 'plinth', 'sill', 'pallet'] as const) expect(MADE[floor][1], floor).toBeLessThan(step);
    expect(MADE.ringWall[1]).toBeGreaterThan(tall);
    expect(MADE.post[1]).toBeGreaterThan(MADE.ringPillar[1] + 0.5);
  });

  it('leaves a bed and a weapons rack the ground they had', () => {
    const [bed, rack] = ['bed', 'weapons_rack'].map((id) => BUILDABLE_BY_ID[id].size);
    expect([bed[0] <= 1.6, bed[2] <= 3.2, rack[0] <= 1.9, rack[2] <= 0.6]).toEqual([true, true, true, true]);
  });
});
