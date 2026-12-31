// A ship of bricks: a hull with walls two studs thick that grows wider from the keel up, pointed at the bow, with ribs and a floor; and
// what stands on one, a mast with a sail of cloth. The one that lies wrecked on the Amber Coast is laid so, and those in the Lantern Harbor.
import { BRICK, BRICKS, held, lay, PLATES, pile, small, type Area } from '../brickwork/lay';
import type { Brick } from '../data/builds';

/** how it is built, in studs, its middle at (0, 0), its keel along x and its bow to the east */
export interface Hull {
  long: number;
  /** how wide at the top */
  wide: number;
  courses: number;
  colours: readonly string[];
  /** the uppermost course is of this */
  rim: string;
  /** what is missing of it: a wreck's holes */
  gone?: (x: number, course: number, z: number) => boolean;
}

/** how far the hull reaches to either side at `x` along it, in a course */
function halfAt({ long, wide, courses }: Hull, x: number, course: number): number {
  const half = wide / 2, t = Math.min(1, (course + 1) / (courses * 0.55)), deep = 0.5 + 0.5 * Math.sqrt(1 - (1 - t) ** 2);
  const bow = long / 2 - (courses - 1 - course) * 0.8, from = long * 0.12, ahead = Math.max(0, (x - from) / (bow - from)), stern = Math.max(0, (-x - long * 0.3) / (long * 0.2));
  return ahead >= 1 || x < -long / 2 + (courses - 1 - course) * 0.4 ? 0 : half * deep * Math.sqrt(1 - ahead ** 2.2) * (1 - 0.22 * stern ** 2);
}
/** whether a stud is within the hull at all */
export const isAboard = (hull: Hull, x: number, course: number, z: number): boolean => Math.abs(z + 0.5) < halfAt(hull, x + 0.5, course);

/** ...and within two studs of its outside: in its wall */
const isSide = (hull: Hull, x: number, course: number, z: number): boolean => isAboard(hull, x, course, z) && [1, 2].some((off) => [[off, 0], [-off, 0], [0, off], [0, -off]].some(([i, k]) => !isAboard(hull, x + i, course, z + k)));

/** Lays it from `up` on. */
export function layHull(hull: Hull, up: number, rnd: () => number): Brick[] {
  const { long, wide, courses, colours, rim, gone } = hull, all: Area = { x: -long / 2, z: -wide / 2, w: long, d: wide };
  const is = (x: number, course: number, z: number): boolean => course >= 0 && isAboard(hull, x, course, z) && !gone?.(x, course, z);
  return held(Array.from({ length: courses }, (_, course) => lay(
    small(BRICKS, 16, 2), all, up + course * BRICK, course === courses - 1 ? [rim] : colours, rnd, (x, z) => is(x, course, z) && (course === 0 || isSide(hull, x, course, z)), course % 2 === 1, // (the lowest is its floor)
  )));
}

/** Boards laid across the hull on its walls, on the top of `course`, from `x0` to `x1`: a deck, of two courses of plates. (What would hang on nothing
 *  is left out.) */
export function layDeck(hull: Hull, course: number, x0: number, x1: number, up: number, colours: readonly string[], rnd: () => number, gone: (x: number, z: number) => boolean = () => false): Brick[] {
  const all: Area = { x: x0, z: -hull.wide / 2, w: x1 - x0, d: hull.wide };
  return held([0, 1].map((n) => lay(PLATES, all, up + (course + 1) * BRICK + n, colours, rnd, (x, z) => isAboard(hull, x, course, z) && !gone(x, z), n === 1)), (x, z) => isSide(hull, x, course, z));
}

/** A mast that stands on `up`, so many courses high, with a yard and a sail under it that hangs across the ship; `stripe`: its other colour */
export function rig(x: number, up: number, high: number, sail: { wide: number; from: number; courses: number; colour: string; stripe: string } | null, rnd: () => number): Brick[] {
  const mast = pile('cylindrical/06_l394100', x, 0, up, high, '#6d4a2b');
  if (!sail) return mast;
  const { wide, from, courses, colour, stripe } = sail, foot = up + from * BRICK;
  // (the sail is a wall one stud thick before the mast, and the yard over it goes through to the mast)
  return [
    ...mast.filter(({ at: [, y] }) => y !== foot + courses * BRICK),
    ...Array.from({ length: courses }, (_, n) => lay(small(BRICKS, 8, 1), { x: x + 1, z: -wide / 2, w: 1, d: wide }, foot + n * BRICK, [Math.floor(n / 2) % 2 ? stripe : colour], rnd, undefined, n % 2 === 1)).flat(),
    ...lay(small(BRICKS, 16, 2), { x: x - 1, z: -wide / 2 - 1, w: 3, d: wide + 2 }, foot + courses * BRICK, ['#6d4a2b'], () => 0.9, (sx, sz) => sx >= x || Math.abs(sz + 0.5) < 2),
  ];
}
