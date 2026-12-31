// Laying the original's loose bricks by the hundred: a floor, a hedge, a wall, a bush cut to a shape, a flight of steps.
//
// A place of the game's own is a list of bricks, each where it lies (data/builds.ts tells one the same way): so many studs to
// the side and to the front of the middle of the place, and so many plates up. Nobody writes such a list down. It says here
// how far the brickwork reaches, and the bricks are picked as one picks them out of a box: the largest that still fits, now
// and then the next, so that no two courses have their joints in the same places.
//
// What is drawn of it says components/world/Brickwork.tsx, what of it is solid solid.ts.
import { pickWith } from '@/lib/rng';
import type { Brick } from '../data/builds';
import { measured, type ModelFile } from '../data/modelSizes';

/** a stud in units of the models' files, and so many plates to a brick */
const STUD = 8;
export const BRICK = 3;

/** a kind of brick to lay with: how many studs it covers from west to east and from north to south, at a turn of 0 */
interface Kind { what: ModelFile; w: number; d: number }
/** a box of bricks to take from, the largest first */
export type Box = readonly Kind[];

const box = (...files: ModelFile[]): Box => files
  .map((what) => { const [w, , d] = measured(what); return { what, w: Math.round(w / STUD), d: Math.round(d / STUD) }; })
  .sort((a, b) => b.w * b.d - a.w * a.d);

export const BRICKS = box(
  'basic/50_l420400', 'basic/48_l420100', 'basic/42_l235600', 'basic/40_l300600', 'basic/38_l300700', 'basic/36_l245600', 'basic/34_l300100',
  'basic/30_l300200', 'basic/26_l300300', 'basic/18_l300800', 'basic/14_l300900', 'basic/12_l301000', 'basic/10_l362200', 'basic/04_l300400',
  'basic/00_l300500',
);
export const PLATES = box(
  'slim/52_l345600', 'slim/50_l302800', 'slim/48_l303300', 'slim/46_l303600', 'slim/44_l395800', 'slim/42_l302900', 'slim/40_l303000',
  'slim/38_l303500', 'slim/36_l303200', 'slim/34_l303100', 'slim/22_l303400', 'slim/20_l379500', 'slim/18_l302000', 'slim/16_l302100',
  'slim/14_l302200', 'slim/12_l346000', 'slim/10_l366600', 'slim/08_l371000', 'slim/06_l362300', 'slim/02_l302300', 'slim/00_l302400',
);
export const TILES = box('tiles/08_l416200', 'tiles/06_l663600', 'tiles/04_l243100', 'tiles/10_l306800', 'tiles/02_l306900', 'tiles/00_l307000');

/** the bricks of a box that cover no more than so many studs, and are no broader than `broad` */
export const small = (from: Box, studs: number, broad = Infinity): Box => from.filter(({ w, d }) => w * d <= studs && Math.min(w, d) <= broad);

/** a rectangle of studs, from its north-west corner */
export interface Area { x: number; z: number; w: number; d: number }

/** how often the next smaller brick is taken instead of the largest that fits */
const CHANGE = 0.3;

/** Lays a course over `area`: of all its studs, or of those that `where` says. `up`: how many plates high it lies. It is begun
 *  at the north-west corner, or (`other`) at the one across: whoever lays every other course from there has no small bricks
 *  over small ones at the far end, which nothing would hold. */
export function lay(
  from: Box, { x: x0, z: z0, w, d }: Area, up: number, colours: readonly string[], rnd: () => number,
  where: (x: number, z: number) => boolean = () => true, other = false,
): Brick[] {
  const free = new Uint8Array(w * d), bricks: Brick[] = [];
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) free[other ? free.length - 1 - z * w - x : z * w + x] = where(x0 + x, z0 + z) ? 1 : 0;
  const fits = (at: number, long: number, deep: number): boolean => {
    if ((at % w) + long > w || at + (deep - 1) * w >= free.length) return false;
    for (let j = 0; j < deep; j++) for (let i = 0; i < long; i++) if (!free[at + j * w + i]) return false;
    return true;
  };
  for (let at = 0; at < free.length; at++) {
    if (!free[at]) continue;
    const change = rnd() < CHANGE, along = rnd() < 0.5;
    let found: { what: ModelFile; long: number; deep: number; turn: number } | null = null, passedOver = 0;
    for (const kind of from) {
      const ways = [{ long: kind.w, deep: kind.d, turn: 0 }, { long: kind.d, deep: kind.w, turn: 1 }];
      const way = (along ? ways : ways.reverse()).find(({ long, deep }) => fits(at, long, deep));
      if (!way) continue;
      found = { what: kind.what, ...way };
      if (!change || passedOver++) break;
    }
    if (!found) continue; // (nothing in the box is as small as that)
    const { what, long, deep, turn } = found;
    for (let j = 0; j < deep; j++) free.fill(0, at + j * w, at + j * w + long);
    const x = (at % w) + long / 2, z = Math.floor(at / w) + deep / 2;
    bricks.push({ what, at: [x0 + (other ? w - x : x), up, z0 + (other ? d - z : z)], turn, colour: pickWith(rnd, colours) });
  }
  return bricks;
}

/** Heaps bricks up to a shape, from `up` on and so many courses high: `inside` says which studs of a course belong to it. It
 *  is hollow, but shut on every side, with walls two studs thick; and a brick that nothing would hold is left out, as at the
 *  side of a bush that hangs over. (So would be the middle of a wide flat top: that is laid over earth.)
 *  `stem`: on what studs it stands, if not on all of them. */
export function heap(
  from: Box, area: Area, up: number, courses: number, colours: readonly string[] | ((course: number) => readonly string[]), rnd: () => number,
  inside: (x: number, course: number, z: number) => boolean, stem: (x: number, z: number) => boolean = () => true,
): Brick[] {
  const { x: x0, z: z0, w, d } = area;
  const is = (x: number, y: number, z: number) => x >= x0 && z >= z0 && x < x0 + w && z < z0 + d && y >= 0 && y < courses && inside(x, y, z);
  const atSide = (x: number, y: number, z: number) => [1, 2].some((far) => !(is(x - far, y, z) && is(x + far, y, z) && is(x, y, z - far) && is(x, y, z + far)));
  const isNeeded = (x: number, y: number, z: number) => [y - 1, y, y + 1].some((course) => !is(x, course, z) || atSide(x, course, z));
  return held(Array.from({ length: courses }, (_, y) => lay(
    from, area, up + y * BRICK, typeof colours === 'function' ? colours(y) : colours, rnd, (x, z) => is(x, y, z) && isNeeded(x, y, z), y % 2 === 1,
  )), stem);
}

/** those of the bricks, course on course, that something holds: the lowest on their `stem`, and whatever is over or under one that is
 *  held */
export function held(courses: readonly (readonly Brick[])[], stem: (x: number, z: number) => boolean = () => true): Brick[] {
  const key = ([x, z]: readonly [number, number]) => `${x} ${z}`;
  const on = courses.map((bricks) => new Map(bricks.flatMap((brick) => studsUnder(brick).map((stud) => [key(stud), brick] as const))));
  const lowest = courses.findIndex((bricks) => bricks.length), first = courses[lowest]?.filter((brick) => studsUnder(brick).some(([x, z]) => stem(x, z)));
  const course = new Map(first?.map((brick) => [brick, lowest]));
  for (const [brick, y] of course) {
    for (const next of [y - 1, y + 1]) {
      for (const stud of studsUnder(brick)) {
        const other = on[next]?.get(key(stud));
        if (other && !course.has(other)) course.set(other, next);
      }
    }
  }
  return courses.flatMap((bricks) => bricks.filter((brick) => course.has(brick)));
}

/** ...and the same of bricks that lie at any height, as whatever is built of more than one kind of them: those that hang together with
 *  what `stands` by itself */
export function hanging(bricks: readonly Brick[], stands: (brick: Brick) => boolean): Brick[] {
  const high = ({ what }: Brick): number => Math.round(measured(what)[1] / 3.2), key = (up: number, x: number, z: number): string => `${up} ${Math.floor(x)} ${Math.floor(z)}`;
  const feet = new Map<string, Brick>(), tops = new Map<string, Brick>();
  for (const brick of bricks) for (const [x, z] of studsUnder(brick)) { feet.set(key(brick.at[1], x, z), brick); tops.set(key(brick.at[1] + high(brick), x, z), brick); }
  const those = new Set(bricks.filter(stands));
  for (const brick of those) for (const [x, z] of studsUnder(brick)) {
    const over = feet.get(key(brick.at[1] + high(brick), x, z)), under = tops.get(key(brick.at[1], x, z));
    if (over) those.add(over);
    if (under) those.add(under);
  }
  return bricks.filter((brick) => those.has(brick));
}

/** the studs a brick covers, each by its north-west corner */
export function studsUnder({ what, at: [x, , z], turn = 0 }: Brick): [x: number, z: number][] {
  const [a, , b] = measured(what).map((v) => Math.round(v / STUD)), [w, d] = turn % 2 ? [b, a] : [a, b];
  return Array.from({ length: w * d }, (_, i) => [x - w / 2 + (i % w), z - d / 2 + Math.floor(i / w)]);
}

/** the same brick so many times, one on the other */
export const pile = (what: ModelFile, x: number, z: number, up: number, times: number, colour: string, turn = 0): Brick[] => {
  const high = Math.round(measured(what)[1] / 3.2);
  return Array.from({ length: times }, (_, i) => ({ what, at: [x, up + i * high, z], turn, colour }));
};

/** `bricks` turned about their middle, all together: a quarter so many times, as a brick itself is (data/builds.ts) */
export const turnedBy = (bricks: readonly Brick[], turns: number): Brick[] => bricks.map(({ at: [x, up, z], turn = 0, ...more }) => {
  const [a, b] = [[x, z], [z, -x], [-x, -z], [-z, x]][turns % 4];
  return { ...more, at: [a, up, b], turn: (turn + turns) % 4 };
});

/** `bricks` somewhere else */
export const moved = (bricks: readonly Brick[], x: number, up: number, z: number): Brick[] => (
  bricks.map((brick) => ({ ...brick, at: [brick.at[0] + x, brick.at[1] + up, brick.at[2] + z] }))
);
