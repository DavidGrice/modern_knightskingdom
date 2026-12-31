// The platform on the third challenge ground: whether it could be laid so of real bricks.
import { describe, expect, it } from 'vitest';
import { clashes, falling, takes } from '@/testing/bricks';
import { UNIT } from '@/lib/scale';
import { PLATFORM } from './plan';
import { platform } from './platform';

const STUD = 8 * UNIT, PLATE = 3.2 * UNIT;

describe('the raised platform', () => {
  const rooms = platform().map(takes), HIGH = PLATFORM.top / PLATE;

  it('is laid of bricks that are not in one another, each on another, or on the earth it is filled with', () => {
    expect(clashes(platform())).toEqual([]);
    const isInside = (x: number, z: number) => Math.abs(x) < PLATFORM.halfX / STUD - 1 && Math.abs(z) < PLATFORM.halfZ / STUD - 1;
    expect(falling(platform(), (_, { x0, x1, y1, z0, z1 }) => Math.abs(y1 - HIGH) < 1e-6 && isInside((x0 + x1) / 2, (z0 + z1) / 2))).toEqual([]);
    expect(platform().length).toBeLessThan(1600);
  });

  it('is as wide, as deep and as high as the plan has it, its top paved all over', () => {
    const [west, east] = [Math.min(...rooms.map(({ x0 }) => x0)), Math.max(...rooms.map(({ x1 }) => x1))];
    expect([west * STUD, east * STUD]).toEqual([-PLATFORM.halfX - PLATFORM.ramp.long, PLATFORM.halfX].map((v) => expect.closeTo(v, 6)));
    const top = rooms.filter(({ y1 }) => Math.abs(y1 - HIGH) < 1e-6);
    const paved = top.reduce((sum, { x0, x1, z0, z1 }) => sum + (Math.min(x1, PLATFORM.halfX / STUD) - Math.max(x0, -PLATFORM.halfX / STUD) > 0 ? (x1 - x0) * (z1 - z0) : 0), 0);
    expect(paved).toBeGreaterThanOrEqual((4 * PLATFORM.halfX * PLATFORM.halfZ) / STUD ** 2 - 0.01);
  });
});
