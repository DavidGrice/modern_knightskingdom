// The ways through what is solid that are wide enough for somebody on foot and too narrow for the walkers' grid (grid.ts): a
// door that stands open, an arch, two posts. The grid's cells are a metre wide and keep their distance from what is solid, so
// none of them is ever free in such an opening. A way through it is a lane there: a straight line down its middle, from open
// ground on the one side to open ground on the other, and whoever takes it keeps to that line.
//
// Only the player's own people go by them (NavGrid.findOwnWay), to whom no door of his is shut either. Nobody lists them.
// They are worked out from what is solid of a thing, as the grid is, so whatever has an opening has a way through it, unless
// something stands in that.
import type { Shape } from '../data/shapes';
import { frameOf } from '../playerPhysics/body';
import type { Solid } from '../solidGeometry';

/** An opening right through a thing, in the thing's own frame: whether one goes through it along the thing's x or its z, where
 *  the middle of it is on both axes, how wide it is, and how far from that middle the thing ends (metres). */
export interface Opening { readonly along: 'x' | 'z'; readonly x: number; readonly z: number; readonly wide: number; readonly long: number }

/** how far they reach to every side who go through, and how much more room than that they need */
const { r: AROUND } = frameOf(false), SPARE = 0.06;

/** The openings of a thing for whoever goes on the ground it stands on: what of it is over `low` and under `high` is in their
 *  way. It has none past its own ends. */
export function openingsOf({ blocks }: Shape, low: number, high: number): Opening[] {
  const inTheWay = blocks.filter(([, y0, , , y1]) => y1 > low && y0 < high);
  return (['x', 'z'] as const).flatMap((along) => {
    const [on, across] = along === 'x' ? [0, 2] : [2, 0];
    const from = Math.min(...inTheWay.map((b) => b[on])), to = Math.max(...inTheWay.map((b) => b[on + 3])), half = (from + to) / 2;
    let end = Infinity;
    return [...inTheWay].sort((a, b) => a[across] - b[across]).flatMap((b): Opening[] => {
      const wide = b[across] - end, side = (b[across] + end) / 2;
      end = Math.max(end === Infinity ? -Infinity : end, b[across + 3]);
      if (!(wide >= 2 * (AROUND + SPARE))) return [];
      return [{ along, x: along === 'x' ? half : side, z: along === 'x' ? side : half, wide, long: (to - from) / 2 }];
    });
  });
}

/** a spot on a lane: which way the lane goes, and how far to either side of its line one may be */
export interface OnLane { readonly x: number; readonly z: number; readonly dx: number; readonly dz: number; readonly room: number }

/** in what steps a lane is looked along (metres) */
const STEP = 0.25;

/** The spots along the way through an opening of `thing`, a step apart, to the first ground that `isOpen` on either side of it,
 *  no farther than `far` from the thing's end. Null if there is none, or if somebody who goes there has no room
 *  (`hasRoom`) somewhere on the way. */
export function laneThrough(
  { x: tx, z: tz, cos, sin }: Solid, { along, x: u, z: v, wide, long }: Opening,
  { far, isOpen, hasRoom }: { far: number; isOpen: (x: number, z: number) => boolean; hasRoom: (x: number, z: number, r: number) => boolean },
): OnLane[] | null {
  const [dx, dz] = along === 'x' ? [cos, -sin] : [sin, cos], x = tx + u * cos + v * sin, z = tz - u * sin + v * cos;
  /** the spots from the middle outward, one way */
  const half = (way: 1 | -1): OnLane[] | null => {
    const spots: OnLane[] = [];
    for (let out = 0; out <= long + far; out += STEP) {
      const at = { x: x + dx * way * out, z: z + dz * way * out };
      if (!hasRoom(at.x, at.z, AROUND)) return null;
      spots.push({ ...at, dx, dz, room: wide / 2 - AROUND });
      if (out > long && isOpen(at.x, at.z)) return spots;
    }
    return null;
  };
  const there = half(1), back = there && half(-1);
  return back && [...back.reverse(), ...there!.slice(1)];
}
