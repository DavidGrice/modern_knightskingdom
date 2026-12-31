// The large buildings laid of loose bricks: that they could be laid so, that nobody is caught in one, and that what is told of
// them is where their bricks are.
import { describe, expect, it } from 'vitest';
import { falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { STUD_UNITS, layOut, type Build } from './builds';
import { BUILDABLE_BY_ID } from './buildables';
import { MILL_AXLE, MILL_DOOR, MILLSTONES, SAILS, WINDMILL } from './landmarkBuilds';
import { drawnAt } from './modelSizes';
import { modelShape, shapeOf, turned, type Block } from './shapes';

const PIECES: Record<string, Build> = { windmill: WINDMILL };
const ALL: Record<string, Build> = { ...PIECES, sails: SAILS, millstones: MILLSTONES };

/** The bricks that are in one another, by what is solid of each: a corner of a tower goes round what fills it, and a battlement
 *  is hollow. */
function inOneAnother({ unit, of }: Build): string[] {
  const HAIR = 0.02, blocks = layOut({ unit, of }).bricks.map(({ what, x, y, z, yaw }) => modelShape(what, unit).blocks.map((block): Block => {
    const [x0, y0, z0, x1, y1, z1] = turned(block, Math.round(yaw / (Math.PI / 2)));
    return [x0 + x, y0 + y, z0 + z, x1 + x, y1 + y, z1 + z];
  }));
  const meet = (a: Block, b: Block) => [0, 1, 2].every((i) => Math.min(a[i + 3], b[i + 3]) - Math.max(a[i], b[i]) > HAIR);
  return blocks.flatMap((its, i) => blocks.slice(i + 1).flatMap((others, k) => (
    its.some((a) => others.some((b) => meet(a, b))) ? [`${of[i].what} at ${of[i].at} / ${of[i + 1 + k].what} at ${of[i + 1 + k].at}`] : []
  )));
}

describe('the large buildings', () => {
  it.each(Object.entries(ALL))('%s is laid as bricks are: none is in another, none hangs in the air, and each has its color', (_, build) => {
    expect(inOneAnother(build)).toEqual([]);
    expect(falling(build.of)).toEqual([]);
    expect(build.of.filter(({ what, colour }) => !colour && !what.startsWith('scenery/'))).toEqual([]);
  });

  it.each(Object.entries(PIECES))('%s is what is built, and catches nobody, open or shut', (id, build) => {
    expect(BUILDABLE_BY_ID[id].made).toBe(build);
    expect(BUILDABLE_BY_ID[id].size).toEqual(layOut(build).size);
    expect(build.of.length).toBeLessThan(300);
    for (const open of [false, true]) expect(trapsIn(shapeOf(id, open))).toEqual([]);
  });
});

/** the middle of the boards of its door, and how far out these come */
function doorOf({ unit, of }: Build) {
  const boards = layOut({ unit, of }).bricks.filter(({ what, z }) => what === 'basic/02_l245300' && z > 0);
  const [, , deep] = drawnAt('basic/02_l245300', unit).size;
  return { boards: boards.length, x: boards.reduce((sum, { x }) => sum + x, 0) / boards.length, z: Math.max(...boards.map(({ z }) => z)) + deep / 2 };
}

describe('the windmill', () => {
  it('has its door where that is offered: in the face of the wall, a stud before the boards', () => {
    const { boards, x, z } = doorOf(WINDMILL);
    expect(boards).toBe(2);
    expect(MILL_DOOR.x).toBeCloseTo(x, 4);
    expect(MILL_DOOR.z).toBeCloseTo(z + STUD_UNITS * WINDMILL.unit, 4);
  });

  it('has sails that turn clear of it, and of whoever stands under them', () => {
    const { size: [wide] } = layOut(SAILS), far = wide / 2;
    expect(MILL_AXLE.y - far).toBeGreaterThan(1.9);
    // before all of it that is as high as they come down
    const reached = shapeOf('windmill').blocks.filter(([x0, , , x1, top]) => top > MILL_AXLE.y - far && x1 > MILL_AXLE.x - far && x0 < MILL_AXLE.x + far);
    expect(Math.max(...reached.map(([, , , , , front]) => front))).toBeLessThanOrEqual(MILL_AXLE.z + 0.01);
  });
});
