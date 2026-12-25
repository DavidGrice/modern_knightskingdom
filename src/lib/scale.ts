// One scale for everything the game draws of the original's models: a minifigure's.
//
// The original made all of its models to one measure, its minifigures among them. A unit of a model's file is a millimetre of
// a real brick: eight of them make a stud, and the five bricks of a minifigure forty. So nothing is given a size of its own
// here. A model is drawn UNIT metres to each of its units (obj/standUpright.ts), as the figures are, and then a horse carries its
// rider, a cup fits the hand and a barrel comes up to one's hip, as they do in a box of bricks.
//
// Two things are larger, and say so where they are laid out: the landscapes (`worldScale` in game/data/worlds.ts), and the
// pieces a castle is built of, whose walls have to meet on the building grid (`size` in game/data/buildables).

/** Metres to a unit of a model's file. With it a minifigure, its head bare, stands 1.75 m tall. */
export const UNIT = 0.35 / 8;
