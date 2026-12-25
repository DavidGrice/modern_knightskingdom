// What a world's bake holds that is not drawn as it lies in the file (game/templateBake.ts does the work): by destination.
// None of it can be told from the file alone, which has neither names nor a tree to it: a bake is one node, its meshes one
// to a material. templateBake.test.ts holds these tables against the files, on a machine that has them.
import parts from './bakedParts.generated.json';

/** some triangles of a bake that follow one another: which of its meshes they are in, the first of them, and how many */
export type Triangles = readonly number[];

/** What is left out, by what it is. Most of it are the toy figures the original's eight worlds were set out with: they cannot
 *  move, they stand twice as tall as the people who live there, and most are of one of those. (Worked out from the original's
 *  own maps by tools/model-parts.py, as all below is.) */
export const LEFT_OUT: Readonly<Record<string, Readonly<Record<string, readonly Triangles[]>>>> = parts.leftOut;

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
