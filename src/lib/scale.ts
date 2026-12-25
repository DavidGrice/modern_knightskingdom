// One scale for everything the game draws of the original's models: a minifigure's.
//
// The original made all of its models to one measure, its minifigures among them. A unit of a model's file is a millimetre of
// a real brick: eight of them make a stud, and the five bricks of a minifigure forty. So nothing is given a size of its own
// here. A model is drawn UNIT metres to each of its units (obj/standUpright.ts), as the figures are, and then a horse carries its
// rider, a cup fits the hand and a barrel comes up to one's hip, as they do in a box of bricks.
//
// Two things are larger, and say so where they are laid out: the landscapes with all that grows (`worldScale` in
// game/data/worlds.ts), and what is laid on the building grid, whose walls have to meet there (GRID_UNIT). Whatever else is
// not life size says how many times life size it is, `scale`, and why.

/** Metres to a unit of a model's file. With it a minifigure, its head bare, stands 1.75 m tall. */
export const UNIT = 0.35 / 8;

/** ...and of a piece of a castle, or of the road, an eighth more: a wall of 160 units is 8 m, four squares of the building grid */
export const GRID_UNIT = 0.05;

/** How tall a piece of the catalogue stands (metres). It is the one height a model can be given, and `heightOf`
 *  (game/data/buildables) the one that gives it: a height made up on the spot does not type-check. */
export type PieceHeight = number & { readonly ofThePiece: true };
