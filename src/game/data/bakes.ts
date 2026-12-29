// What a world's bake holds that is not drawn as it lies in the file (game/templateBake.ts does the work): by destination.
// None of it can be told from the file alone, which has neither names nor a tree to it: a bake is one node, its meshes one
// to a material. templateBake.test.ts and places.test.ts hold these tables against the files, on a machine that has them.
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import parts from './bakedParts.generated.json';

/** some triangles of a bake that follow one another: which of its meshes they are in, the first of them, and how many */
export type Triangles = readonly number[];

/** What is left out, by what it is. Most of it are the toy figures the original's eight worlds were set out with: they cannot
 *  move, they stand twice as tall as the people who live there, and most are of one of those. (Worked out from the original's
 *  own maps by tools/model-parts.py, as all below is.) */
export const LEFT_OUT: Readonly<Record<string, Readonly<Record<string, readonly Triangles[]>>>> = parts.leftOut;

/** What is taken out because it stands there anew, as large as beside a minifigure: the castles of the eight worlds, their walls and
 *  the bridge (data/castles.ts). The land goes on under all of it. */
export const SET_ANEW: Readonly<Record<string, Readonly<Record<string, readonly Triangles[]>>>> = parts.setAnew;

/** What hangs over the road before the gates of the castles of Richard's six challenges: the drawbridge, which is up there,
 *  and a banner on its pole. It is no ground to stand on: one walks beneath it. (The bridges that are down are part of the
 *  road.) */
export const BAKED_OVERHEAD: Readonly<Record<string, readonly Triangles[]>> = parts.overhead;

/** a thing set out on the land of a bake: two corners of the box it fills in the file, which nothing else has a corner in, and
 *  how high the land is under it (heights grow downward there) */
export interface SetOut { readonly box: readonly (readonly number[])[]; readonly ground: number }

/** What else the original's worlds were set out with, by what it is: carts, engines, goods. It stays, but not as large as it
 *  lies there: the landscapes are drawn larger than the people who walk in them. */
export const SET_OUT: Readonly<Record<string, Readonly<Record<string, SetOut>>>> = parts.setOut;

/** The plates that the roads of a world are paved with, by their kind: `all` of them are taken out, and one, whose underside
 *  has its middle `at` in the file, and which is `runs`, is laid again wherever a plate of its kind is to be (ROADS). */
export const PLATES: Readonly<Record<string, Readonly<Record<string, {
  readonly at: readonly number[]; readonly runs: readonly Triangles[]; readonly all: readonly Triangles[];
}>>>> = parts.roads;

/** how thick a plate is (units of the file) */
export const PLATE_THICK = 1.6;

/** a plate of a road: its kind, its middle on the map (units of the map, as the places in places.ts are told), and how many quarters it is
 *  turned to the left. A straight one leads north and south, a corner north and east. */
export interface Laid { readonly kind: string; readonly x: number; readonly z: number; readonly quarters: number }

/** how long a plate is on the map, as large as beside a minifigure: 256 units of its own */
const LONG = 256 * UNIT / WORLD_SCALE;
/** so many plates one after another: the middle of the first, and which way they go on */
const row = (many: number, x: number, z: number, [east, south]: readonly [number, number]): Laid[] => (
  Array.from({ length: many }, (_, i) => ({ kind: 'straight', x: x + i * east * LONG, z: z + i * south * LONG, quarters: east ? 1 : 0 }))
);
const [NORTHWARD, EASTWARD, SOUTHWARD] = [[0, -1], [1, 0], [0, 1]] as const;

/** How the roads lead that the original's maps have before a castle and at the bridge. A plate as large as beside a minifigure is
 *  little more than half as long as the ones that lay there, so there are more of them, along the same way. What they lie on is level
 *  there, and how high it is in the file is `ground`: their feet are on it, and their tops where they always were. */
export const ROADS: Readonly<Record<string, { readonly ground: number; readonly laid: readonly Laid[] }>> = {
  // King's Approach: north from the castle's drawbridge, a step (0.6 m) off the end of it
  'template-01': { ground: 1, laid: row(5, 1406.1, 549.15 - 8 - LONG / 2, NORTHWARD) },
  // The River Landing: from either end of the bridge, and round a corner; that of the east bank round another
  'template-03': {
    ground: -97.5,
    laid: [
      ...row(2, 886.8, -482.3, EASTWARD), { kind: 'corner', x: 886.8 + 2 * LONG, z: -482.3, quarters: 2 },
      ...row(1, 886.8 + 2 * LONG, -482.3 + LONG, SOUTHWARD), { kind: 'corner', x: 886.8 + 2 * LONG, z: -482.3 + 2 * LONG, quarters: 0 },
      ...row(2, 886.8 + 3 * LONG, -482.3 + 2 * LONG, EASTWARD),
      { kind: 'corner', x: 547.4, z: -482.3, quarters: 0 }, ...row(4, 547.4, -482.3 - LONG, NORTHWARD),
    ],
  },
};
