// The easiest way over a land, and what knows of it once it is laid.
import { afterEach, describe, expect, it } from 'vitest';
import { LOTS } from './plan';
import type { Point } from './routes';
import { easiest, layTrail, trailFar, trailOf } from './trails';

const PLACE = 'template-01', { x, z } = LOTS[PLACE];
/** a valley with a ring of mountains 200 m out, 60 m high, and one pass through it to the east */
const ring = (px: number, pz: number): number => {
  const [dx, dz] = [px - x, pz - z], pass = Math.abs(dz) < 24 && dx > 0 ? 0.1 : 1;
  return 60 * pass * Math.exp(-(((Math.hypot(dx, dz) - 200) / 30) ** 2));
};
const at = (dx: number, dz: number): Point => [x + dx, z + dz];
afterEach(() => layTrail(PLACE, null));

describe('the easiest way over a land', () => {
  it('goes round by the pass, and not over the mountains', () => {
    const way = easiest(PLACE, at(-400, 0), at(-60, 0), ring)!;
    expect([way[0], way[way.length - 1]]).toEqual([at(-400, 0), at(-60, 0)]);
    expect(Math.max(...way.map(([px, pz]) => ring(px, pz)))).toBeLessThan(12);
    expect(way.some(([px, pz]) => px > x + 150 && Math.abs(pz - z) < 40)).toBe(true);
    for (const [i, [px, pz]] of way.slice(1).entries()) expect(Math.hypot(px - way[i][0], pz - way[i][1])).toBeLessThan(20);
  });
  it('is straight on where it is level, and none where no way leads', () => {
    const way = easiest(PLACE, at(0, 0), at(160, 0), () => 3)!;
    expect(Math.max(...way.map(([, pz]) => Math.abs(pz - z)))).toBeLessThan(STEP);
    expect(easiest(PLACE, at(0, 0), at(160, 0), (px) => (px > x + 80 ? 90 : 0))).toBeNull();
    expect(easiest('dungeon', at(0, 0), at(9, 0), () => 0)).toBeNull();
  });
  it('is found again by whoever asks how near it is, until it is taken up', () => {
    layTrail(PLACE, [at(0, 0), at(100, 0)]);
    expect([trailFar(x + 50, z + 3), trailFar(x + 50, z + 30), trailOf(PLACE)!.length]).toEqual([3, Infinity, 2]);
    layTrail(PLACE, null);
    expect([trailFar(x + 50, z), trailOf(PLACE)]).toEqual([Infinity, undefined]);
  });
});
const STEP = 8;
