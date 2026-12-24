// What a world's bake holds that is not drawn as it lies in the file (game/templateBake.ts does the work): by destination.
// None of it can be told from the file alone, which has neither names nor a tree to it: a bake is one node, its meshes one
// to a material. templateBake.test.ts holds these tables against the files, on a machine that has them.
import parts from './bakedParts.generated.json';

/** some triangles of a bake that follow one another: which of its meshes they are in, the first of them, and how many */
export type Triangles = readonly number[];

/** What is left out, by what it is. Most of it are the toy figures the original's eight worlds were set out with: they cannot
 *  move, they stand twice as tall as the people who live there, and most are of one of those. What else was set out with them
 *  (the castles, the engines, the carriage, the dragon) is part of the landscape and stays. (Worked out from the original's
 *  own maps by tools/model-parts.py, as the bridges below are.) */
export const LEFT_OUT: Readonly<Record<string, Readonly<Record<string, readonly Triangles[]>>>> = parts.leftOut;

/** What hangs over the road before the gates of the castles of Richard's six challenges: the drawbridge, which is up there,
 *  and a banner on its pole. It is no ground to stand on: one walks beneath it. (The bridges that are down are part of the
 *  road.) */
export const BAKED_OVERHEAD: Readonly<Record<string, readonly Triangles[]>> = parts.overhead;
