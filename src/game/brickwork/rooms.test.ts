// The rooms inside buildings: that one sees bricks wherever one looks in them, and that none is in the way.
import { describe, expect, it } from 'vitest';
import { takes, type Room } from '@/testing/bricks';
import { INTERIORS, WALLS_OUT } from '../data/interiors';
import type { Brick } from '../data/builds';
import { levelsOf } from '../mosaic/mosaic';
import { PLATE, STUD } from './floors';
import { glassOf, stonesOf } from './hall';
import { beamsOf, roomOf } from './rooms';

const HAIR = 0.02, NONE = levelsOf({});
/** what fills a room's windows, and the gap in its floor, but is no part of its walls */
const FILLED: Readonly<Record<string, readonly Brick[]>> = { keep: [...Object.values(stonesOf('star', NONE)).flat(), ...glassOf('star', NONE)] };
const ROOMS = Object.entries(INTERIORS).map(([type, { halfX, halfZ, height }]) => {
  const [x, z] = [halfX, halfZ].map((half) => (half + WALLS_OUT) / STUD);
  return { type, x, z, top: height / PLATE, up: beamsOf(type), bricks: [...roomOf(type), ...(FILLED[type] ?? [])].map(takes) };
});
const isIn = ({ x0, x1, y0, y1, z0, z1 }: Room, x: number, y: number, z: number) => x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1;
/** spots from one end to the other, a little less than a stud or two plates apart, and off the joints of the bricks */
const along = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) }, (_, i) => from + (i + 0.5) * step + 0.013);

describe.each(ROOMS)('the room of $type', ({ x, z, top, up: beams, bricks }) => {
  it('has no brick in the space one is in, but its beams over it', () => {
    const inside = bricks.filter(({ x0, x1, y0, y1, z0, z1 }) => (
      Math.min(x, x1) - Math.max(-x, x0) > HAIR && Math.min(z, z1) - Math.max(-z, z0) > HAIR && Math.min(top, y1) - Math.max(0, y0) > HAIR
    ));
    expect(inside).toEqual([]);
  });

  // (a door is a stud behind the face of its wall, and so is the glass of a window)
  it('is shut on all sides: bricks lie just behind every spot of its floor, its walls and its ceiling', () => {
    const open: string[] = [], look = (what: string, x: number, y: number, z: number, orAt = [x, z]) => { if (!bricks.some((brick) => isIn(brick, x, y, z) || isIn(brick, orAt[0], y, orAt[1]))) open.push(`${what} ${[x, y, z].map((v) => v.toFixed(1)).join(' ')}`); };
    for (const a of along(-x, x, 0.93)) for (const b of along(-z, z, 0.93)) { look('floor', a, -0.5, b); look('ceiling', a, top + beams + 0.5, b); }
    for (const up of along(0, top, 1.7)) {
      for (const a of along(-x, x, 0.93)) { look('north', a, up, -z - 0.5, [a, -z - 1.5]); look('south', a, up, z + 0.5); }
      for (const b of along(-z, z, 0.93)) { look('west', -x - 0.5, up, b, [-x - 1.5, b]); look('east', x + 0.5, up, b, [x + 1.5, b]); }
    }
    expect(open).toEqual([]);
  });
});

it('is the same room every time', () => {
  for (const { type } of ROOMS) expect(roomOf(type)).toBe(roomOf(type));
});
