// What a world's bake holds that is not drawn as it lies in the file (game/templateBake.ts does the work): by destination.
// None of it can be told from the file alone, which has neither names nor a tree to it: a bake is one node, its meshes one
// to a material. templateBake.test.ts holds these tables against the files, on a machine that has them.
import parts from './bakedParts.generated.json';

/** The meshes that are cards of trees and grass tufts, by their place in the file: single ones, and the walls of forest
 *  along the hillsides. Each is a print on a flat ground of one colour (lib/cardCutout.ts), one mesh to a print. */
export const BAKED_CARDS: Readonly<Record<string, readonly number[]>> = {
  'template-01': [55, 56, 57, 58, 59, 60, 61, 62, 63],
  'template-02': [40, 41],
  'template-03': [27, 28, 29, 30, 31, 32],
  'template-04': [37, 39, 40, 41, 42, 43, 44, 45],
  'template-05': [41, 44, 45, 46, 47, 48, 49],
  'template-06': [71, 74, 75, 76, 77, 78, 79, 80, 81],
  'template-07': [31],
  'template-08': [1, 2],
};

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
