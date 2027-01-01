// What a settlement builds as it grows: that it could be laid so, that nobody is caught in it, and that what is told of it is where its
// bricks are.
import { describe, expect, it } from 'vitest';
import { clashes, falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { layOut, STUD_UNITS, type Build } from './builds';
import { BUILDABLE_BY_ID } from './buildables';
import { drawnAt } from './modelSizes';
import { shapeOf } from './shapes';
import { COTTAGE, COTTAGE_DOOR, FOUNTAIN, LANTERN, PADDOCK, STAKE_GATE, STONE_COTTAGE, SWAN, SWAN_POND, SWIM, townHouse, TOWN_HOUSES, WELL } from './townBuilds';

const PIECES: Record<string, Build> = { cottage: COTTAGE, stone_cottage: STONE_COTTAGE, well: WELL, swan_pond: SWAN_POND, paddock: PADDOCK, stake_gate: STAKE_GATE, town_fountain: FOUNTAIN, lantern: LANTERN,
  ...Object.fromEntries(Object.entries(TOWN_HOUSES).map(([color, house]) => [townHouse(color), house])) };

describe('what a settlement builds', () => {
  it.each(Object.entries({ ...PIECES, swan: SWAN }))('%s is laid as bricks are: none is in another, none hangs in the air, and each has its color', (_, build) => {
    expect(clashes(build.of)).toEqual([]);
    expect(falling(build.of)).toEqual([]);
    expect(build.of.filter(({ colour }) => !colour)).toEqual([]);
  });

  it.each(Object.entries(PIECES))('%s is what is built, and catches nobody', (id, build) => {
    expect(BUILDABLE_BY_ID[id].made).toBe(build);
    expect(BUILDABLE_BY_ID[id].size).toEqual(layOut(build).size);
    expect(build.of.length).toBeLessThan(300);
    expect(trapsIn(shapeOf(id))).toEqual([]);
  });
});

it('has the door of a cottage where that is offered: a stud before its boards, under the arch', () => {
  const boards = layOut(COTTAGE).bricks.filter(({ what }) => what === 'basic/02_l245300'), [, , deep] = drawnAt('basic/02_l245300', COTTAGE.unit).size;
  expect(boards).toHaveLength(2);
  expect(COTTAGE_DOOR.x).toBeCloseTo((boards[0].x + boards[1].x) / 2, 4);
  expect(COTTAGE_DOOR.z).toBeCloseTo(boards[0].z + deep / 2 + STUD_UNITS * COTTAGE.unit, 4);
});

it('has swans that swim on the water and never over its bank', () => {
  const water = layOut(SWAN_POND).bricks.filter(({ what }) => what.startsWith('slim/')), { size: [wide, , long] } = layOut(SWAN), far = Math.hypot(wide, long) / 2;
  const isWet = (x: number, z: number) => water.some((plate) => { const [w, , d] = drawnAt(plate.what, SWAN_POND.unit).size; return Math.abs(plate.x - x) <= d / 2 + 0.01 && Math.abs(plate.z - z) <= w / 2 + 0.01; });
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * 2 * Math.PI, x = SWIM.x * Math.cos(a), z = SWIM.z * Math.sin(a);
    for (const [dx, dz] of [[0, 0], [far * 0.7, 0], [-far * 0.7, 0], [0, far * 0.7], [0, -far * 0.7]]) expect([i, isWet(x + dx, z + dz)]).toEqual([i, true]);
  }
});
