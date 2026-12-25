// One scale for everything the game draws of the original's models: a minifigure's.
//
// The original made all of its models to one measure, its minifigures among them. A unit of a model's file is a millimetre of
// a real brick: eight of them make a stud, and the five bricks of a minifigure forty. So nothing is given a size of its own
// here. A model is drawn UNIT metres to each of its units (obj/standUpright.ts), as the figures are, and then a horse carries its
// rider, a cup fits the hand and a barrel comes up to one's hip, as they do in a box of bricks.
//
// Two things are larger: a castle's masonry, whose walls have to meet on the building grid (GRID_UNIT), and the landscapes
// with all that grows (WORLD_SCALE). Whatever else is not life size says how large it is, and why.

/** Metres to a unit of a model's file. With it a minifigure, its head bare, stands 1.75 m tall. */
export const UNIT = 0.35 / 8;

/** ...and of a piece of a castle, or of the road, an eighth more: a wall of 160 units is 8 m, four squares of the building grid */
export const GRID_UNIT = 0.05;

/** ...and of the eight worlds' landscapes, and of a tree wherever it grows. They were made smaller three times, after playing
 *  them, the last time in August 2026: a castle is 29 m wide now. Nothing else has to be changed with it, for the places there
 *  are written in the landscapes' own units (game/data/places.ts). */
export const WORLD_SCALE = 0.075;

/** How tall a piece of the catalogue stands (metres). It is the one height a model can be given, and `heightOf`
 *  (game/data/buildables) the one that gives it: a height made up on the spot does not type-check. */
export type PieceHeight = number & { readonly ofThePiece: true };
