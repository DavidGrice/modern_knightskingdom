// The large buildings laid of loose bricks: that they could be laid so, that nobody is caught in one, and that what is told of
// them is where their bricks are.
import { describe, expect, it } from 'vitest';
import { falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { STUD_UNITS, layOut, type Build } from './builds';
import { BUILDABLE_BY_ID } from './buildables';
import { CHAPEL, CHAPEL_BELL, CHAPEL_DOOR, LION_GATE, MILL_AXLE, MILL_DOOR, MILLSTONES, RAVEN_TOWER, SAILS, SCRIBES_HOUSE, WINDMILL } from './landmarkBuilds';
import { drawnAt } from './modelSizes';
import { frameOf } from '@/game/playerPhysics/body';
import { roomFor, solidAt } from '../solidGeometry';
import { modelShape, shapeOf, turned, type Block } from './shapes';

const PIECES: Record<string, Build> = { windmill: WINDMILL, chapel: CHAPEL, raven_tower: RAVEN_TOWER, lion_gate: LION_GATE, scribes_house: SCRIBES_HOUSE };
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
    expect(build.of.filter(({ what, colour }) => !colour && !/^(scenery|buildings)\//.test(what))).toEqual([]);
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

it('has the door of each where that is offered: a stud before its boards, under the arch', () => {
  for (const [build, door] of [[WINDMILL, MILL_DOOR], [CHAPEL, CHAPEL_DOOR]] as const) {
    const { boards, x, z } = doorOf(build);
    expect(boards).toBe(2);
    expect(door.x).toBeCloseTo(x, 4);
    expect(door.z).toBeCloseTo(z + STUD_UNITS * build.unit, 4);
  }
});

it('has the bell of the chapel hang in the open under its spire, with room to swing', () => {
  const { bricks } = layOut(CHAPEL), floor = bricks.filter(({ what, z }) => what === 'slim/34_l303100' && z > 0).at(-1)!;
  expect([CHAPEL_BELL.x, CHAPEL_BELL.y, CHAPEL_BELL.z]).toEqual([floor.x, floor.y, floor.z].map((v) => expect.closeTo(v, 4)));
  const round = shapeOf('chapel').blocks.filter(([x0, y0, z0, x1, y1, z1]) => (
    y0 < CHAPEL_BELL.y - 0.02 && y1 > CHAPEL_BELL.y - 1.2 && x1 > CHAPEL_BELL.x - 0.3 && x0 < CHAPEL_BELL.x + 0.3 && z1 > CHAPEL_BELL.z - 0.2 && z0 < CHAPEL_BELL.z + 0.2
  ));
  expect(round).toEqual([]);
});

it("lets one walk into the scribe's house up to the desk, under the arch", () => {
  const { size: [, , deep] } = BUILDABLE_BY_ID.scribes_house, solids = [solidAt(shapeOf('scribes_house'), { x: 0, z: 0 })];
  const { r, tall, step } = frameOf(false), desk = -0.35; // (the desk's front edge; a body stops its own width before it)
  for (let z = deep / 2 + 0.5; z > desk + r + 0.05; z -= 0.05) expect([z, roomFor(solids, [], 0, z, { r, low: step, high: tall })]).toEqual([z, true]);
  expect(roomFor(solids, [], 0, desk - 0.4, { r, low: step, high: tall })).toBe(false);
});

describe('the windmill', () => {

  it('has sails that turn clear of it, and of whoever stands under them', () => {
    const { size: [wide] } = layOut(SAILS), far = wide / 2;
    expect(MILL_AXLE.y - far).toBeGreaterThan(1.9);
    // before all of it that is as high as they come down
    const reached = shapeOf('windmill').blocks.filter(([x0, , , x1, top]) => top > MILL_AXLE.y - far && x1 > MILL_AXLE.x - far && x0 < MILL_AXLE.x + far);
    expect(Math.max(...reached.map(([, , , , , front]) => front))).toBeLessThanOrEqual(MILL_AXLE.z + 0.01);
  });
});
