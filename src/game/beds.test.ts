// Where people lie in their beds: on what the bed is laid of, and in nothing of it.
import { describe, expect, it } from 'vitest';
import { UNIT } from '@/lib/scale';
import { lyingIn } from './beds';
import { standsAt } from './data/buildables';
import { layOut } from './data/builds';
import { BED, STRAW_BED } from './data/hallBuilds';
import { INTERIORS, pocketFor } from './data/interiors';
import { buildShape } from './data/shapes';
import { solidAt, topUnder, type Solid } from './solidGeometry';
import type { PlacedBuilding } from './types';

const piece = (type: string): PlacedBuilding => ({ id: 'b1', type, x: 30, z: -12, rot: 1, built: 1 });
/** what lies under somebody from their soles (0) to the top of their head (1), on either side of the middle, in metres from
 *  their back */
function under({ x, y, z, turn }: ReturnType<typeof lyingIn>, bed: Solid): number[] {
  const TALL = 44 * UNIT, HALF_THICK = 0.17, SIDE = 0.25;
  return Array.from({ length: 12 }, (_, i) => (i + 0.5) / 12).flatMap((part) => [-SIDE, SIDE].map((side) => {
    const along = -part * TALL, at = [x + side * Math.cos(turn) + along * Math.sin(turn), z - side * Math.sin(turn) + along * Math.cos(turn)];
    return topUnder([bed], at[0], at[1], 0, 50) - (y - HALF_THICK);
  }));
}

describe('somebody asleep', () => {
  it('lies on the bed, with the board at its head behind them', () => {
    const bed = piece('bed'), at = standsAt(bed);
    for (const gap of under(lyingIn(bed), solidAt(buildShape(BED), at))) expect(gap).toBeCloseTo(0, 2);
  });

  it('lies on the straw of a hut, with their head on the pillow', () => {
    const hut = piece('hut'), room = pocketFor('hut', hut.id), { x, z, yaw: turn = 0 } = INTERIORS.hut.furniture.find(({ what }) => what === 'pallet')!;
    const gaps = under(lyingIn(hut), solidAt(buildShape(STRAW_BED), { x: room.x + x, z: room.z + z, turn }));
    expect(Math.max(...gaps)).toBeCloseTo(0, 2);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(-layOut(STRAW_BED).size[1] / 2 - 0.001);
    expect(gaps.slice(-4).every((gap) => gap > -0.01)).toBe(true);
  });
});
