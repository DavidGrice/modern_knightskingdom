// Where a placed piece stands, and how it is placed to stand somewhere: the stone of a castle's wall is to one side of its
// model's middle, and it is the stone that has to be on the line the wall is built on (footprints.ts).
import { describe, expect, it } from 'vitest';
import { ownToWorld, wrapAngle } from '@/lib/math';
import type { PlacedBuilding } from '../../types';
import { shapeOf } from '../shapes';
import { BUILDABLES } from './catalog';
import { placedAt, standsAt } from './footprints';

const placed = (over: Partial<PlacedBuilding>): PlacedBuilding => ({ id: 'b901', type: 'mc005', x: 0, z: 0, rot: 0, ...over });
const rounded = (all: number[]) => all.map((v) => +v.toFixed(4) + 0);

describe('where a placed piece stands', () => {
  it('is where its stone is on its square, whichever way it is turned; a freeform one is turned as far as it says', () => {
    // the shaft of a low wall is 0.6 m before the middle of its model: a quarter turn takes what is to the south to the east
    const middles = [0, 1, 2, 3].map((rot) => {
      const { x, z, turn } = standsAt(placed({ x: 10, z: 20, rot: rot as 0 }));
      return rounded([x - 10, z - 20, turn]);
    });
    expect(middles).toEqual([[0, 0.6, 0], [0.6, 0, 1.5708], [0, -0.6, 3.1416], [-0.6, 0, 4.7124]]);
    const { y, scale, ...at } = standsAt(placed({ x: 1, y: 3, z: 2, yaw: 0.3, scale: 1.5 }));
    expect([y, scale, at.turn]).toEqual([3, 1.5, 0.3]);
    const stone = ownToWorld(at, 0, -0.6 * 1.5);
    expect(rounded([stone.x, stone.z])).toEqual([1, 2]);
  });

  it('is on its square with its middle, for whatever is no run of wall', () => {
    for (const { id } of BUILDABLES.filter((b) => !b.onItsStone)) {
      expect(standsAt(placed({ type: id, x: 1, z: 2, rot: 1 })), id).toEqual({ x: 1, y: 0, z: 2, turn: Math.PI / 2, scale: 1 });
    }
  });

  it('has the walls of a castle in one line, of whatever kind they are, and whichever way each of them looks', () => {
    const walls = BUILDABLES.filter((b) => b.onItsStone).map((b) => b.id);
    expect(walls.sort()).toEqual(['c2_wall', 'mc005', 'mc006', 'mc008', 'mc009', 'mc010', 'stonewall']);
    for (const type of walls) {
      // (a breach leaves the shaft at both ends)
      const shaft = shapeOf(type).blocks.filter(([x0, y0, , x1, y1]) => y0 <= 0 && y1 > 2 && (x0 < -3.9 || x1 > 3.9));
      for (const rot of [0, 2] as const) {
        const { z, turn } = standsAt(placed({ type, rot })), sides = shaft.map(([, , z0, , , z1]) => [z0, z1].map((v) => z + v * Math.cos(turn)).sort((a, b) => a - b));
        // the front of it is as far before the line whatever wall it is: its buttresses stand out of it
        expect(sides.some(([low, high]) => Math.abs(low + 0.2) < 0.01 && Math.abs(high - 0.2) < 0.01), `${type} ${rot}: ${sides}`).toBe(true);
      }
    }
  });

  it('is where it was to stand, if it was placed for that', () => {
    for (const type of ['mc005', 'warcart']) {
      for (let turn = -7; turn < 7; turn += 0.31) {
        const at = placedAt(type, { x: 5, y: 2, z: -6, turn }), stands = standsAt(placed({ type, ...at }));
        expect([stands.x, stands.y, stands.z], `${type} ${turn}`).toEqual([expect.closeTo(5, 9), 2, expect.closeTo(-6, 9)]);
        expect(wrapAngle(stands.turn - turn), `${type} ${turn}`).toBeCloseTo(0, 9);
        expect(Math.abs(wrapAngle(at.rot * (Math.PI / 2) - turn)), 'its footprint is that of the quarter turn next to that').toBeLessThanOrEqual(Math.PI / 4 + 1e-9);
      }
    }
  });
});
