// Where a placed piece stands, and how it is placed to stand somewhere: its stone may be to one side of its model's middle,
// and it is the stone that has to be on the square (collision.ts's solidOffset). And what of it stops people.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { wrapAngle } from '@/lib/math';

/** what each piece is made of, as the game measured it; not read yet, if there is nothing */
const known = vi.hoisted(() => ({ shapes: null as Record<string, object[]> | null }));
vi.mock('../../collisionShapes', () => ({ shapeFor: (type: string) => known.shapes?.[type] ?? null, shapesLoaded: () => !!known.shapes }));

import type { PlacedBuilding } from '../../types';
import { collisionBoxesFor, knownSolidOffsetRotated, placedAt, solidOffsetRotated, solidsOf, standsAt } from './collision';

const stone = (cx: number, cz: number) => [{ cx, cy: 1, cz, hx: 1, hy: 1, hz: 0.4 }];
const placed = (over: Partial<PlacedBuilding>): PlacedBuilding => ({ id: 'b901', type: 'mc005', x: 0, z: 0, rot: 0, ...over });
afterEach(() => { known.shapes = null; });

describe('where a placed piece stands', () => {
  it('is where its stone is on its square, whichever way it is turned; a freeform one is turned as far as it says', () => {
    known.shapes = { mc005: stone(0.2, -0.8) };
    // its model is so far to the other side: a quarter turn takes what is to the east to the north
    const middles = [0, 1, 2, 3].map((rot) => { const { x, z, turn } = standsAt(placed({ x: 10, z: 20, rot: rot as 0 })); return [x - 10, z - 20, turn]; });
    expect(middles.map((all) => all.map((v) => +v.toFixed(4) + 0))).toEqual([[-0.2, 0.8, 0], [0.8, 0.2, 1.5708], [0.2, -0.8, 3.1416], [-0.8, -0.2, 4.7124]]);
    expect(standsAt(placed({ y: 3, yaw: 0.3, scale: 1.5 }))).toEqual({ x: expect.closeTo(-0.2, 9), y: 3, z: expect.closeTo(0.8, 9), turn: 0.3, scale: 1.5 });
    expect(standsAt(placed({ type: 'warcart' }))).toEqual({ x: 0, y: 0, z: 0, turn: 0, scale: 1 }); // (nothing is known to be to one side of it)
  });

  it('is where it was to stand, if it was placed for that', () => {
    known.shapes = { mc005: stone(0.2, -0.8) };
    for (let turn = -7; turn < 7; turn += 0.31) {
      const at = placedAt('mc005', { x: 5, y: 2, z: -6, turn }), stands = standsAt(placed(at));
      expect([stands.x, stands.y, stands.z], `${turn}`).toEqual([expect.closeTo(5, 9), 2, expect.closeTo(-6, 9)]);
      expect(wrapAngle(stands.turn - turn), `${turn}`).toBeCloseTo(0, 9);
      expect(Math.abs(wrapAngle(at.rot * (Math.PI / 2) - turn)), 'it blocks the way as the quarter turn next to that').toBeLessThanOrEqual(Math.PI / 4 + 1e-9);
    }
  });

  it('is told anew once it is known what the pieces are made of', () => {
    expect([solidOffsetRotated('mc006', 0), knownSolidOffsetRotated('mc006', 0)]).toEqual([[0, 0], null]);
    known.shapes = { mc006: stone(0, 0.5) };
    expect([solidOffsetRotated('mc006', 0), knownSolidOffsetRotated('mc006', 1)]).toEqual([[0, 0.5], [0.5, -0]]);
  });
});

describe('what a placed piece stops people with', () => {
  it('is all of it; and if it stands open, only what of it stays then', () => {
    const post = { cx: -1.8, cy: 2, cz: 0, hx: 0.2, hy: 2, hz: 0.4, stays: true }, bars = { cx: 0, cy: 1.5, cz: 0.1, hx: 1.6, hy: 1.5, hz: 0.1 };
    known.shapes = { gate: [post, bars] };
    for (const rot of [0, 1, 2, 3]) {
      const all = collisionBoxesFor('gate', rot);
      expect(all).toHaveLength(2);
      expect([solidsOf({ type: 'gate', rot: rot as 0 }, false), solidsOf({ type: 'gate', rot: rot as 0 }, true)]).toEqual([all, [all[0]]]);
    }
  });

  it('is nothing of a door that is open: that is one thing, and goes as such', () => {
    known.shapes = { door: stone(0, 0) };
    expect([solidsOf({ type: 'door', rot: 0 }, false).length, solidsOf({ type: 'door', rot: 0 }, true)]).toEqual([1, []]);
    known.shapes = null; // (nor before it is known what it is made of)
    expect([solidsOf({ type: 'door', rot: 0 }, false).length, solidsOf({ type: 'door', rot: 0 }, true)]).toEqual([1, []]);
  });
});
