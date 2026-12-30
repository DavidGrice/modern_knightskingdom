// Builds of the original's bricks: where each of them is, and how much room they take together.
import { describe, expect, it } from 'vitest';
import { GRID_UNIT, UNIT } from '@/lib/scale';
import { studsUnder } from '../brickwork/lay';
import { GATE, GATEHOUSE, GATEWAY, just, layOut, MARKED_OUT, type Build, type Laid } from './builds';
import { heightOf, sizeFor } from './buildables';
import { drawnAt, measured } from './modelSizes';

const roughly = (all: readonly number[]) => all.map((v) => expect.closeTo(v, 6));
const [w, h, d] = measured('basic/12_l301000'); // a brick of 1 by 4 studs

describe('a build', () => {
  it('that is one model is as large as that, and stands in the middle', () => {
    const { size, bricks } = layOut(just('basic/12_l301000', UNIT));
    expect(size).toEqual(drawnAt('basic/12_l301000', UNIT).size);
    expect(bricks).toEqual([{ what: 'basic/12_l301000', colour: undefined, x: 0, y: 0, z: 0, yaw: 0 }]);
  });

  it('of several is told by the stud and by the plate, and stands over its own middle, on the ground', () => {
    const build: Build = { unit: 0.1, of: [
      { what: 'basic/12_l301000', at: [20, 6, -7] }, // from wherever that is
      { what: 'basic/12_l301000', at: [20, 9, -7], turn: 1, colour: '#807f7f' }, // on it, crosswise
      { what: 'basic/12_l301000', at: [24, 9, -7], turn: 2 },
    ] };
    const { size, bricks } = layOut(build), wide = d / 2 + 4 * 8 + w / 2; // (from the end of the turned one to the side of the last)
    expect(size).toEqual(roughly([wide * 0.1, (3 * 3.2 + h) * 0.1, d * 0.1]));
    const left = -wide / 2 + d / 2; // where the middle of the turned one is
    expect(bricks.map(({ x, y, z, yaw }) => [x, y, z, yaw])).toEqual([
      roughly([left * 0.1, 0, 0, 0]), roughly([left * 0.1, 0.96, 0, Math.PI / 2]), roughly([(left + 32) * 0.1, 0.96, 0, Math.PI]),
    ]);
    expect(bricks.map(({ colour }) => colour)).toEqual([undefined, '#807f7f', undefined]);
  });
});

describe("the castle's gate", () => {
  it('is as wide as two squares of the grid, and lets a rider through', () => {
    expect(layOut(GATE).size).toEqual(roughly([4, 5.76, 1.6]));
    expect([sizeFor('gate', 0)[0], heightOf('gate')]).toEqual(roughly([4, 5.76]));
    expect(GATEWAY).toBeCloseTo(3.2, 9);
  });

  it('has a tower on either side of it in the front of a castle, that is as wide as a run of its walls', () => {
    const { size, bricks } = layOut(GATEHOUSE);
    expect(size).toEqual(roughly([8, 6.24, 1.6]));
    // both sides are the same but the other way about, and the gate is in the middle as it is by itself
    const [gate, ...towers] = bricks, half = towers.length / 2, near = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
    expect(gate).toEqual(layOut(GATE).bricks[0]);
    const spots = (side: Laid[], sign: number) => side.map(({ what, x, y, z, yaw }) => [what, near(sign * x), near(y), near(z), near(yaw)]);
    expect(spots(towers.slice(0, half), -1)).toEqual(spots(towers.slice(half), 1));
  });

  it('has nothing of its towers stand in its way or in the air, or in one another', () => {
    /** the room that a brick takes: [from, to] along each way */
    const room = ({ what, x, y, z, yaw }: Laid) => {
      const [across, high, deep] = drawnAt(what, GRID_UNIT).size, [hx, hz] = Math.round(yaw / (Math.PI / 2)) % 2 ? [deep / 2, across / 2] : [across / 2, deep / 2];
      return [[x - hx, x + hx], [y, y + high], [z - hz, z + hz]];
    };
    const meet = ([a, b]: number[], [from, to]: number[]) => a < to - 1e-6 && b > from + 1e-6;
    const [gate, ...towers] = layOut(GATEHOUSE).bricks, rooms = towers.map(room), [[from, to]] = room(gate);
    // (a panel of wall is hollow, and holds the bricks that lie across it in that: all others are as solid as they are long)
    const isPanel = (i: number) => towers[i].what === 'castle/14_l444400';
    for (const [i, [x, y, z]] of rooms.entries()) {
      expect(meet(x, [from, to]), towers[i].what).toBe(false);
      const rests = y[0] < 1e-6 || rooms.some(([ox, oy, oz], k) => meet(x, ox) && meet(z, oz) && (Math.abs(oy[1] - y[0]) < 1e-6 || (isPanel(k) && k !== i && meet(y, oy))));
      expect(rests, `${towers[i].what} ${y[0]} m up`).toBe(true);
      rooms.forEach((other, k) => {
        if (k > i && isPanel(i) === isPanel(k)) expect([x, y, z].every((side, way) => meet(side, other[way])), `${towers[i].what} in ${towers[k].what}`).toBe(false);
      });
    }
  });
});

describe('what marks out a castle on its foundation', () => {
  it('is one low course for each kind of socket, laid without a gap, and no larger than what goes there', () => {
    const most = { corner: [4, 4], wall: [8, 2.4], centre: [6, 6] };
    for (const [kind, build] of Object.entries(MARKED_OUT)) {
      const [w, h, d] = layOut(build).size, [wide, deep] = most[kind as keyof typeof most], studs = build.of.flatMap(studsUnder);
      expect([w <= wide + 1e-6, d <= deep + 1e-6, h], kind).toEqual([true, true, expect.closeTo(3.2 * GRID_UNIT, 6)]);
      expect([new Set(studs.map((at) => at.join(' '))).size, studs.length], kind).toEqual(Array(2).fill(Math.round((w * d) / (8 * GRID_UNIT) ** 2)));
    }
  });
});
