// Rock that is hollow inside, laid of bricks: a mine, a barrow, the face of a quarry.
//
// It is told by columns, one to a stud: up to which course there is rock, and from which to which it is hollow, if at all.
// (So nothing hollow lies over anything else that is.) Of all that rock only the bricks are laid that one sees, from the
// inside or from the open: they are held by the rock behind them, which is not there.
//
// What is walked on in there is ground (groundIn), and what one sees of the rock is solid.
import { pickWith } from '@/lib/rng';
import type { Brick } from '../data/builds';
import { BRICK, BRICKS, lay, PLATES, studsUnder, type Area, type Box } from './lay';

/** a column that has land on it, or rock as high as anybody can see */
export const COVERED = 999;

/** 0 to 1, the same all over a square of `side` studs and another in the next: what makes rock rough. `salt`: for more than
 *  one such pattern over the same ground. */
export function rough(x: number, z: number, side: number, salt: number): number {
  let h = Math.imul(Math.floor(x / side), 0x1f123bb5) ^ Math.imul(Math.floor(z / side), 0x5f356495) ^ Math.imul(salt, 0x2545f491);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

export interface Rock {
  area: Area;
  /** over each stud, row by row: up to which course there is rock... */
  top: Int16Array;
  /** ...and from which course to which it is hollow (the same twice, if it is not) */
  floor: Int16Array;
  ceil: Int16Array;
}

export function rockOf(area: Area, top: (x: number, z: number) => number, hollow: (x: number, z: number) => readonly [floor: number, ceil: number] | null): Rock {
  const n = area.w * area.d, rock: Rock = { area, top: new Int16Array(n), floor: new Int16Array(n), ceil: new Int16Array(n) };
  for (let i = 0; i < n; i++) {
    const x = area.x + (i % area.w), z = area.z + Math.floor(i / area.w), space = hollow(x, z);
    rock.top[i] = top(x, z);
    if (space) [rock.floor[i], rock.ceil[i]] = space;
  }
  return rock;
}

/** which column a stud is in; -1 out of the rock's area */
export const columnAt = ({ area: { x: x0, z: z0, w, d } }: Rock, x: number, z: number): number => (
  x < x0 || z < z0 || x >= x0 + w || z >= z0 + d ? -1 : (Math.floor(z) - z0) * w + Math.floor(x) - x0
);
/** what is hollow over a stud: from which course to which, or null */
export function hollowAt(rock: Rock, x: number, z: number): [floor: number, ceil: number] | null {
  const at = columnAt(rock, x, z);
  return at < 0 || rock.floor[at] === rock.ceil[at] ? null : [rock.floor[at], rock.ceil[at]];
}

/** the colours of the rock at a spot, by its stud and its course */
export type Seam = (x: number, course: number, z: number) => readonly string[];

/** a course's studs that are laid, and the part of the rock's area where any of them lie */
interface Page { at: Uint8Array; x0: number; x1: number; z0: number; z1: number }

/** what one sees of the rock, by its courses */
function seen({ area: { w, d }, top, floor, ceil }: Rock): Map<number, Page> {
  const pages = new Map<number, Page>();
  const mark = (x: number, course: number, z: number): void => {
    let page = pages.get(course);
    if (!page) pages.set(course, page = { at: new Uint8Array(w * d), x0: x, x1: x, z0: z, z1: z });
    page.at[z * w + x] = 1;
    page.x0 = Math.min(page.x0, x);
    page.x1 = Math.max(page.x1, x);
    page.z0 = Math.min(page.z0, z);
    page.z1 = Math.max(page.z1, z);
  };
  const isRock = (i: number, course: number): boolean => course < top[i] && !(course >= floor[i] && course < ceil[i]);
  for (let z = 0; z < d; z++) {
    for (let x = 0; x < w; x++) {
      const i = z * w + x;
      if (ceil[i] > floor[i] && isRock(i, ceil[i])) mark(x, ceil[i], z);
      if (top[i] < COVERED && top[i] > 0 && isRock(i, top[i] - 1)) mark(x, top[i] - 1, z);
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, z > 0 ? i - w : -1, z < d - 1 ? i + w : -1]) {
        if (n < 0) continue;
        for (let course = floor[n]; course < ceil[n]; course++) if (isRock(i, course)) mark(x, course, z);
        if (top[i] < COVERED) for (let course = Math.max(0, top[n]); course < top[i]; course++) if (isRock(i, course)) mark(x, course, z);
      }
    }
  }
  return pages;
}

/** The rock laid: `faces`, what one sees of it from the open and from the inside, and `floors`, the plates one walks on in
 *  there. (The edge of a step is a brick of the rock.) `up`: how many plates high the course 0 begins; `where` says where no
 *  floor is wanted, since something else lies there. */
export function layRock(
  rock: Rock, from: Box, up: number, seams: { rock: Seam; floor: Seam }, rnd: () => number, where: (x: number, z: number) => boolean = () => true,
): { faces: Brick[]; floors: Brick[] } {
  const { area, floor, ceil } = rock, pages = seen(rock);
  const coloured = (bricks: readonly Brick[], seam: Seam, course: number): Brick[] => (
    bricks.map((brick) => ({ ...brick, colour: pickWith(rnd, seam(brick.at[0], course, brick.at[2])) }))
  );
  const has = (course: number, x: number, z: number): boolean => pages.get(course)?.at[(z - area.z) * area.w + x - area.x] === 1;
  const levels = new Set<number>();
  floor.forEach((level, i) => { if (ceil[i] > level) levels.add(level); });
  const upwards = (courses: Iterable<number>) => [...courses].sort((a, b) => a - b);
  return {
    faces: upwards(pages.keys()).flatMap((course) => {
      const { x0, x1, z0, z1 } = pages.get(course)!, part = { x: area.x + x0, z: area.z + z0, w: x1 - x0 + 1, d: z1 - z0 + 1 };
      return coloured(lay(from, part, up + course * BRICK, [''], rnd, (x, z) => has(course, x, z), (course & 1) === 1), seams.rock, course);
    }),
    floors: upwards(levels).flatMap((level) => coloured(
      lay(PLATES, area, up + level * BRICK - 1, [''], rnd, (x, z) => hollowAt(rock, x, z)?.[0] === level && !has(level - 1, x, z) && where(x, z)), seams.floor, level,
    )),
  };
}

/** a brick of one stud */
const ONE = BRICKS[BRICKS.length - 1].what;
/** What is solid of `faces`, as layRock has them: all but what lies under a floor. The edge of a step is a brick of the rock,
 *  but the step is ground (groundIn), and with a body to it as well a flight of stairs is a row of walls to whoever looks for
 *  a way by the height of the ground (nav/grid.ts). */
export const overTheFloors = (rock: Rock, faces: readonly Brick[], up: number): Brick[] => faces.flatMap((brick) => {
  const course = (brick.at[1] - up) / BRICK, studs = studsUnder(brick), over = studs.filter(([x, z]) => (hollowAt(rock, x, z)?.[0] ?? -Infinity) <= course);
  return over.length === studs.length ? brick : over.map(([x, z]): Brick => ({ what: ONE, at: [x + 0.5, brick.at[1], z + 0.5] }));
});

/** What one stands on in there: rectangles, and the course each lies at. */
export function groundIn(rock: Rock): { x0: number; z0: number; x1: number; z1: number; course: number }[] {
  const { area, floor, ceil } = rock, { w, d } = area, done = new Uint8Array(w * d), found: { x0: number; z0: number; x1: number; z1: number; course: number }[] = [];
  const is = (i: number, course: number) => !done[i] && ceil[i] > floor[i] && floor[i] === course;
  for (let i = 0; i < w * d; i++) {
    const course = floor[i];
    if (!is(i, course)) continue;
    const x = i % w, z = (i - x) / w;
    let long = 1, deep = 1;
    while (x + long < w && is(i + long, course)) long++;
    const whole = (row: number) => { for (let k = 0; k < long; k++) if (!is(i + row * w + k, course)) return false; return true; };
    while (z + deep < d && whole(deep)) deep++;
    for (let row = 0; row < deep; row++) done.fill(1, i + row * w, i + row * w + long);
    found.push({ x0: area.x + x, z0: area.z + z, x1: area.x + x + long, z1: area.z + z + deep, course });
  }
  return found;
}
