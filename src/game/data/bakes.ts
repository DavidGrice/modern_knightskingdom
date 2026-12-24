// What a world's bake holds that is not drawn as it lies in the file (game/templateBake.ts does the work): by destination.
// None of it can be told from the file alone, which has neither names nor a tree to it: a bake is one node, its meshes one
// to a material. templateBake.test.ts holds both tables against the files, on a machine that has them.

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

type Corner = readonly [x: number, y: number, z: number];

/** A figure standing in a bake: the box it fills, in the landscape's own units, from its middle (x to the east, z to the
 *  south, as data/places.ts has them) and up from its lowest point. */
export interface BakedFigure {
  who: string;
  min: Corner;
  max: Corner;
}

/** The toy figures the original's maps were set out with. They cannot move, they stand twice as tall as the people who live
 *  there, and most are of one of those: they are taken out. What else was set out with them (the castles, the engines, the
 *  carriage, the dragon) is part of the landscape and stays. */
export const BAKED_FIGURES: Readonly<Record<string, readonly BakedFigure[]>> = {
  'template-01': [
    { who: 'the Queen', min: [1443, 208, 304], max: [1470, 263, 334] },
    { who: 'the King', min: [1367, 208, 303], max: [1392, 254, 324] },
    { who: 'John of Mayne', min: [1366, 208, 442], max: [1397, 261, 471] },
    { who: 'a halberdier', min: [1447, 208, 32], max: [1478, 286, 85] },
  ],
  'template-02': [
    { who: 'Richard, mounted, with his lance', min: [555, 13, 694], max: [645, 91, 722] },
    { who: 'Cedric, mounted, with his lance', min: [60, 13, 529], max: [150, 93, 559] },
  ],
  'template-03': [
    { who: 'Princess Storm', min: [568, 194, -488], max: [594, 246, -462] },
    { who: 'Cedric', min: [891, 194, -482], max: [929, 256, -454] },
  ],
  'template-04': [
    { who: 'Weezil', min: [442, 347, 2299], max: [477, 397, 2324] },
    { who: 'Gilbert', min: [929, 347, 2057], max: [957, 413, 2101] },
    { who: 'Cedric', min: [637, 347, 2229], max: [665, 413, 2273] },
  ],
  'template-06': [
    { who: 'Weezil', min: [289, 208, 657], max: [324, 258, 682] },
    { who: 'Richard', min: [282, 208, 779], max: [312, 261, 808] },
    { who: 'the Queen', min: [518, 208, 919], max: [545, 263, 949] },
    { who: 'the King', min: [504, 208, 856], max: [529, 255, 877] },
    { who: 'John of Mayne', min: [617, 208, 900], max: [652, 262, 924] },
    { who: 'Gilbert', min: [517, 208, 609], max: [545, 271, 647] },
    { who: 'a guard', min: [177, 208, 757], max: [208, 287, 811] },
    { who: "one of Cedric's men", min: [537, 208, 394], max: [575, 258, 421] },
    { who: 'Cedric', min: [544, 208, 540], max: [572, 268, 575] },
  ],
  'template-07': [
    { who: 'Richard', min: [226, 197, 291], max: [257, 250, 320] },
    { who: 'Gilbert', min: [146, 197, 407], max: [172, 248, 433] },
  ],
};
