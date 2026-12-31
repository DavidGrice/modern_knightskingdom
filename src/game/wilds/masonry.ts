// Walls and what stands beside them, for all wild places that have been built in: laid of bricks course by course, with openings in them
// under arches, whole or fallen down as far as one says.
import type { Brick } from '../data/builds';
import { BRICK, BRICKS, lay, small, type Area, type Box } from '../brickwork/lay';

/** a way through a wall, or a window: so many studs from where the wall begins, so many broad, and from which course on how many high */
export interface Opening { at: number; wide: number; foot: number; high: number }
export interface Wall {
  /** its north-west corner (studs), which way it runs from there, how long and how thick it is */
  x: number;
  z: number;
  along: 'x' | 'z';
  long: number;
  thick: number;
  /** how many plates high it stands, and how many courses it has: everywhere, or so many studs from where it begins */
  up: number;
  high: number | ((at: number) => number);
  openings?: readonly Opening[];
  colours: readonly string[];
  /** what it is laid of, if not of the bricks any wall is */
  of?: Box;
}

/** the arches there are for a wall: what they span, what they stand on to either side of that (a stud each), and how many courses high they are */
const ARCHES = [{ what: 'arches/10_l330700', wide: 4, high: 2 }, { what: 'arches/12_l330800', wide: 6, high: 2 }] as const;
const WALLING = small(BRICKS, 16, 2);

/** A wall. An opening four or six studs wide has an arch over it where the wall is still as high as that; where it is not, or the opening
 *  is of another breadth, it is open to the sky. */
export function wall({ x, z, along, long, thick, up, high, openings = [], colours, of = WALLING }: Wall, rnd: () => number): Brick[] {
  const top = typeof high === 'function' ? high : () => high, tops = Array.from({ length: long }, (_, at) => Math.round(top(at))), bricks: Brick[] = [];
  const isX = along === 'x', area: Area = isX ? { x, z, w: long, d: thick } : { x, z, w: thick, d: long };
  const spans = openings.map((opening) => {
    const arch = ARCHES.find(({ wide }) => wide === opening.wide), head = opening.foot + opening.high, over = tops.slice(opening.at - 1, opening.at + opening.wide + 1);
    return { ...opening, head, arch: arch && opening.at > 0 && Math.min(...over) >= head + arch.high ? arch : undefined };
  });
  for (let course = 0; course < Math.max(...tops); course++) {
    bricks.push(...lay(of, area, up + course * BRICK, colours, rnd, (sx, sz) => {
      const at = isX ? sx - x : sz - z;
      if (course >= tops[at]) return false;
      return !spans.some(({ at: from, wide, foot, head, arch }) => (
        (at >= from && at < from + wide && course >= foot && (!arch || course < head)) || (!!arch && at >= from - 1 && at <= from + wide && course >= head && course < head + arch.high)
      ));
    }, course % 2 === 1));
  }
  for (const { at, wide, head, arch } of spans) {
    if (!arch) continue;
    for (let i = 0; i < thick; i++) {
      const [along_, aside] = [at + wide / 2, i + 0.5];
      bricks.push({ what: arch.what, at: isX ? [x + along_, up + head * BRICK, z + aside] : [x + aside, up + head * BRICK, z + along_], turn: isX ? 1 : 0, colour: colours[(i + at) % colours.length] });
    }
  }
  return bricks;
}

/** the four walls of a room, each with its own openings: `area` is all they stand on; the ones to the north and the south go through */
export function room(
  area: Area, up: number, high: Wall['high'], colours: readonly string[], rnd: () => number, { thick = 2, north, south, west, east }: { thick?: number } & Partial<Record<'north' | 'south' | 'west' | 'east', readonly Opening[]>> = {},
): Brick[] {
  const { x, z, w, d } = area, inner = d - 2 * thick;
  return [
    ...wall({ x, z, along: 'x', long: w, thick, up, high, openings: north, colours }, rnd), ...wall({ x, z: z + d - thick, along: 'x', long: w, thick, up, high, openings: south, colours }, rnd),
    ...wall({ x, z: z + thick, along: 'z', long: inner, thick, up, high, openings: west, colours }, rnd), ...wall({ x: x + w - thick, z: z + thick, along: 'z', long: inner, thick, up, high, openings: east, colours }, rnd),
  ];
}

/** How high a wall still stands that has fallen down: so many courses at some spots of it, and between those a slope that is broken off
 *  in steps two studs long. */
export const fallen = (points: readonly (readonly [at: number, high: number])[]) => (at: number): number => {
  const s = Math.floor(at / 2) * 2, i = points.findIndex(([to]) => to > s), [a, b] = i < 0 ? [points[points.length - 1], points[points.length - 1]] : [points[Math.max(0, i - 1)], points[i]];
  const high = b[0] === a[0] ? a[1] : a[1] + (b[1] - a[1]) * ((s - a[0]) / (b[0] - a[0]));
  return Math.max(0, high + Math.sin(s * 12.9898 + points.length * 7.7) * 0.9);
};
