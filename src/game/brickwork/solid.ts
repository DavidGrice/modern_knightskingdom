// What of laid bricks is solid, for whoever walks, climbs or shoots there (solids.ts): the bricks' own shapes, as measured.
//
// A hedge maze is some three thousand bricks, and whoever walks in it would be held against each. But what stops them is
// the hedge and not the bricks it is laid of. So the bricks of each course are laid together to as few rectangles as may
// be, and what stands on what is the same all the way up becomes one block. They are told by patches of ground, for most
// questions are about one spot, and what is out of its reach is told apart by the distance of the patch alone.
import { UNIT } from '@/lib/scale';
import type { Brick } from '../data/builds';
import { joined, modelShape, shapeFrom, turned, type Block } from '../data/shapes';
import { solidAt, type Solid } from '../solidGeometry';

const STUD = 8 * UNIT, PLATE = 3.2 * UNIT;
/** half a stud: all that is laid begins and ends at a whole number of them */
const HALF = STUD / 2;
/** the side of a patch, in half studs */
const PATCH = 48;
/** what lies no higher than this is a floor (metres) */
const LOW = 0.1;

const isWhole = (v: number): boolean => Math.abs(v / HALF - Math.round(v / HALF)) < 0.02;

/** The cells of one course in one patch, a bit for each, as few rectangles: each as long as it can be, and then as deep. */
function rectangles(cells: Uint8Array): [x0: number, z0: number, x1: number, z1: number][] {
  const found: [number, number, number, number][] = [];
  for (let at = 0; at < cells.length; at++) {
    if (!cells[at]) continue;
    const x = at % PATCH, z = (at - x) / PATCH;
    let long = 1, deep = 1;
    while (x + long < PATCH && cells[at + long]) long++;
    const whole = (row: number) => { for (let i = 0; i < long; i++) if (!cells[at + row * PATCH + i]) return false; return true; };
    while (z + deep < PATCH && whole(deep)) deep++;
    for (let row = 0; row < deep; row++) cells.fill(0, at + row * PATCH, at + row * PATCH + long);
    found.push([x, z, x + long, z + deep]);
  }
  return found;
}

interface Patch {
  col: number;
  row: number;
  /** its courses, by the height of their feet and their tops */
  courses: Map<string, { y0: number; y1: number; cells: Uint8Array }>;
  /** what is of no course, for it does not lie on the studs */
  others: Block[];
}

/** what is solid of the bricks by patches, each told from its own north-west corner: of those that lie as a floor, or of all
 *  that stands higher */
function patchesOf(bricks: readonly Brick[], floors: boolean, low: number): Patch[] {
  const patches = new Map<string, Patch>(), side = PATCH * HALF;
  const patchAt = (col: number, row: number): Patch => {
    const key = `${col} ${row}`;
    let patch = patches.get(key);
    if (!patch) patches.set(key, patch = { col, row, courses: new Map(), others: [] });
    return patch;
  };
  for (const { what, at, turn = 0 } of bricks) {
    const [bx, by, bz] = [at[0] * STUD, at[1] * PLATE, at[2] * STUD];
    for (const block of modelShape(what, UNIT).blocks) {
      const [a, b, c, d, e, f] = turned(block, turn), [x0, y0, z0, x1, y1, z1] = [a + bx, b + by, c + bz, d + bx, e + by, f + bz];
      if (y1 <= low !== floors) continue;
      if (![x0, z0, x1, z1].every(isWhole)) {
        const [col, row] = [(x0 + x1) / 2, (z0 + z1) / 2].map((v) => Math.floor(v / side));
        patchAt(col, row).others.push([x0 - col * side, y0, z0 - row * side, x1 - col * side, y1, z1 - row * side]);
        continue;
      }
      const course = `${y0.toFixed(3)} ${y1.toFixed(3)}`, [i0, k0, i1, k1] = [x0, z0, x1, z1].map((v) => Math.round(v / HALF));
      for (let k = k0; k < k1; k++) {
        for (let i = i0; i < i1; i++) {
          const col = Math.floor(i / PATCH), row = Math.floor(k / PATCH), { courses } = patchAt(col, row);
          let laid = courses.get(course);
          if (!laid) courses.set(course, laid = { y0, y1, cells: new Uint8Array(PATCH * PATCH) });
          laid.cells[(k - row * PATCH) * PATCH + i - col * PATCH] = 1;
        }
      }
    }
  }
  return [...patches.values()];
}

const blocksOf = ({ courses, others }: Patch): readonly Block[] => joined([
  ...[...courses.values()].flatMap(({ y0, y1, cells }) => rectangles(cells).map(([x0, z0, x1, z1]): Block => [x0 * HALF, y0, z0 * HALF, x1 * HALF, y1, z1 * HALF])),
  ...others,
]);

/** The floors among `bricks`: what is ground there, and no step up. Rectangles, and how high each lies (metres). `low`: what
 *  lies higher is none (under the ground, where floors are at any height, it is Infinity). */
export const floorsOf = (bricks: readonly Brick[], low = LOW): { x0: number; z0: number; x1: number; z1: number; y: number }[] => (
  patchesOf(bricks, true, low).flatMap((patch) => blocksOf(patch).map(([x0, , z0, x1, y, z1]) => {
    const [x, z] = [patch.col * PATCH * HALF, patch.row * PATCH * HALF];
    return { x0: x0 + x, z0: z0 + z, x1: x1 + x, z1: z1 + z, y };
  }))
);

/** `bricks` but for their floors, laid round the spot (x, z) of a world on ground of the height y: as solid as they are
 *  together. (`low`: as of floorsOf. For what has none among it, however low it is, it is -Infinity.) */
export function solidsOf(bricks: readonly Brick[], { x, y = 0, z }: { x: number; y?: number; z: number }, low = LOW): Solid[] {
  const middle = PATCH / 2 * HALF;
  return patchesOf(bricks, false, low).map((patch) => solidAt(
    shapeFrom(blocksOf(patch).map(([x0, y0, z0, x1, y1, z1]): Block => [x0 - middle, y0, z0 - middle, x1 - middle, y1, z1 - middle])),
    { x: x + patch.col * PATCH * HALF + middle, y, z: z + patch.row * PATCH * HALF + middle },
  ));
}
