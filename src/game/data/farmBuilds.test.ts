// What a homestead builds of the original's loose bricks: that they are laid as bricks are, and stand where their stand-ins did.
import { describe, expect, it } from 'vitest';
import { layOut, type Build, type Laid } from './builds';
import { BUILDABLE_BY_ID, sizeFor } from './buildables';
import { HUT, HUT_DOOR, PALISADE, STABLE, STABLE_DOOR, STALLS, STOCKPILE, STOREHOUSE } from './farmBuilds';
import { drawnAt } from './modelSizes';
import { shapeFrom, shapeOf, type Block } from './shapes';
import { trapsIn } from '@/testing/traps';

const ALL: Record<string, Build> = { palisade: PALISADE, stockpile: STOCKPILE, storehouse: STOREHOUSE, stable: STABLE, hut: HUT };

/** the room that a brick takes, from and to along x, up and z (its studs apart) */
const room = ({ what, x, y, z, yaw }: Laid, unit: number): [number, number][] => {
  const [across, high, deep] = drawnAt(what, unit).size, [hx, hz] = Math.round(yaw / (Math.PI / 2)) % 2 ? [deep / 2, across / 2] : [across / 2, deep / 2];
  return [[x - hx, x + hx], [y, y + high], [z - hz, z + hz]];
};
const TINY = 1e-6;
/** how far two of them share a way */
const shared = ([a, b]: [number, number], [from, to]: [number, number]) => Math.min(b, to) - Math.max(a, from);
/** a crate holds what is put into it */
const isCrate = ({ what }: Laid) => what === 'scenery/l301500';

describe('what a homestead builds of bricks', () => {
  it('takes up no more ground than the crate, the fence and the wall that stood in for it: saved castles stand on that', () => {
    for (const [id, [across, deep]] of Object.entries({ stockpile: [1.4, 1.9], storehouse: [3, 4], palisade: [4, 0.5], stable: [6, 6] })) {
      const [w, d] = sizeFor(id, 0);
      expect([id, w <= across + TINY, d <= deep + TINY, w > across * 0.9, d > deep * 0.75]).toEqual([id, true, true, true, true]);
    }
    // (a run of palisade is a square of the grid wide, or there would be gaps in it)
    expect(sizeFor('palisade', 0)[0]).toBeCloseTo(4, 9);
  });

  it('is laid as bricks are: none is in another, and each stands on the ground or on one below it', () => {
    for (const [id, build] of Object.entries(ALL)) {
      const { bricks } = layOut(build), rooms = bricks.map((b) => room(b, build.unit));
      const wrong: string[] = [];
      rooms.forEach((a, i) => {
        const under = rooms.some((b, k) => k !== i && Math.abs(b[1][1] - a[1][0]) < 0.03 && shared(a[0], b[0]) > 0.05 && shared(a[2], b[2]) > 0.05);
        const inACrate = rooms.some((b, k) => k !== i && isCrate(bricks[k]) && a[1][0] < b[1][1] && a.every((way, n) => shared(way, b[n]) > 0.05));
        if (a[1][0] > TINY && !under && !inACrate) wrong.push(`${bricks[i].what} hangs at ${a.map(([v]) => v.toFixed(2))}`);
        rooms.slice(i + 1).forEach((b, k) => {
          const other = bricks[i + 1 + k];
          if (!isCrate(bricks[i]) && !isCrate(other) && a.every((way, n) => shared(way, b[n]) > 0.03)) wrong.push(`${bricks[i].what} in ${other.what} at ${a.map(([v]) => v.toFixed(2))}`);
        });
      });
      expect(wrong, id).toEqual([]);
    }
  });

  it('tells where the stable\'s door and its stalls are as they are laid', () => {
    const { bricks } = layOut(STABLE), middle = (of: Laid[]) => of.reduce((sum, { x }) => sum + x, 0) / of.length;
    const boards = bricks.filter(({ what }) => what === 'basic/02_l245300'), arches = bricks.filter(({ what }) => what === 'arches/10_l330700');
    expect([boards.length, arches.length]).toEqual([3, 2]);
    expect(STABLE_DOOR.x).toBeCloseTo(middle(boards), 6);
    for (const b of boards) expect(STABLE_DOOR.z).toBeCloseTo(room(b, STABLE.unit)[2][1], 6);
    expect(STALLS.map(({ x }) => x)).toEqual(arches.map(({ x }) => expect.closeTo(x, 6)));
  });

  it('tells where the hut\'s door is as it is laid', () => {
    const { bricks } = layOut(HUT), boards = bricks.filter(({ what }) => what === 'basic/02_l245300');
    expect(boards).toHaveLength(2);
    expect(HUT_DOOR.x).toBeCloseTo((boards[0].x + boards[1].x) / 2, 6);
    for (const b of boards) expect(HUT_DOOR.z - 8 * HUT.unit).toBeCloseTo(room(b, HUT.unit)[2][1], 6);
  });

  it('catches nobody between it and what is built next to it', () => {
    // each of them with another of the pieces a homestead is made of on the next square of the grid before its front
    const NEXT = { storehouse: ['palisade', 'stonewall', 'storehouse'], stable: ['palisade', 'stonewall'], hut: ['palisade', 'stonewall', 'hut'] }, ASIDE = [-1, 0];
    const beside = (id: string, other: string, turn: number, aside: number): Block[] => {
      // (a piece stands with its left and its back on lines of the grid, two metres apart)
      const [wide, , deep] = BUILDABLE_BY_ID[id].size, [w, d] = sizeFor(other, turn), next = Math.ceil(deep / 2) * 2;
      const at = { x: aside * 2 - wide / 2 + w / 2, z: next - deep / 2 + d / 2 };
      const { blocks } = shapeOf(other);
      return blocks.map(([x0, y0, z0, x1, y1, z1]) => (
        turn ? [at.x + z0, y0, at.z - x1, at.x + z1, y1, at.z - x0] : [at.x + x0, y0, at.z + z0, at.x + x1, y1, at.z + z1]
      ));
    };
    for (const [id, others] of Object.entries(NEXT)) for (const other of others) for (const turn of [0, 1]) for (const aside of ASIDE) {
      const both = [...shapeOf(id).blocks, ...beside(id, other, turn, aside)];
      // (looked at by spots that are 10 cm apart: a way out may be so narrow that it lies between two of them)
      const getsOut = [0, 0.05].some((shift) => (
        !trapsIn(shapeFrom(both.map(([x0, y0, z0, x1, y1, z1]): Block => [x0, y0, z0 + shift, x1, y1, z1 + shift]))).length
      ));
      expect(getsOut, `${id}, ${other} ${turn} ${aside}`).toBe(true);
    }
  });

  it('is of few enough bricks for a village of them, and each has its colour', () => {
    for (const [id, build] of Object.entries(ALL)) {
      expect(build.of.length, id).toBeLessThan(140);
      // (what stands about is as the original paints it: its loose bricks are all yellow)
      for (const { what, colour } of build.of) expect([what, !!colour || what.startsWith('scenery/')]).toEqual([what, true]);
    }
  });

  it('is what is built: each of the catalogue is as large as its bricks are', () => {
    for (const [id, build] of Object.entries(ALL)) {
      expect(BUILDABLE_BY_ID[id].made, id).toBe(build);
      expect(BUILDABLE_BY_ID[id].size, id).toEqual(layOut(build).size);
    }
  });
});
