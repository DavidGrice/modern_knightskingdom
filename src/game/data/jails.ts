// The jails as their buildings stand there, seen from outside: the way in, and the spots behind the bars. Told from the middle of
// the building's foot, in metres, with its door on the south side of it (+z). How many each holds is in the catalog (`jail`), and
// the rooms one steps into are data/interiors.ts's.

/** a spot of a building, and how high its floor is there */
interface Within { x: number; y: number; z: number }

export interface JailPlan {
  /** before the door, on the ground: where somebody comes to who is led in, or, if there is something in the way of that, the next */
  before: { x: number; z: number }[];
  /** ...and from there in */
  way: Within[];
  /** a ladder that stands there while somebody is led in: its foot, and how high it goes */
  ladder?: Within & { height: number };
  /** where one sees them stand afterwards, the ones at the back first: one for each that it holds, and one or two more, for whom
   *  the player crams in. More than that do not go in. */
  seen: Within[];
}

/** the floor of the cell, and the one upstairs in the tower (metres) */
const CELL = 0.48, UPSTAIRS = 3.52;
/** how far out the ladder of the tower stands, clear of the ledge under its door */
const UP_BY = 0.8;

export const JAILS: Readonly<Record<string, JailPlan>> = {
  'oc6094-2': {
    before: [{ x: 0, z: 2.6 }],
    way: [{ x: 0, y: CELL, z: 1.5 }, { x: 0, y: CELL, z: -0.2 }],
    seen: [{ x: -0.55, y: CELL, z: -0.8 }, { x: 0.25, y: CELL, z: -0.8 }, { x: -0.25, y: CELL, z: -0.3 }, { x: 0.5, y: CELL, z: -0.3 }],
  },
  c6_jail: {
    // (as far out as its door reaches when it swings, and then some, or they would walk through it who come from the west)
    before: [{ x: 0, z: 5 }, { x: 0, z: 3 }],
    way: [{ x: 0, y: 0, z: 1.2 }],
    seen: [{ x: 0, y: 0, z: -0.3 }, { x: -0.78, y: 0, z: -0.3 }, { x: 0.78, y: 0, z: -0.3 }, { x: -0.4, y: 0, z: 0.4 }],
  },
  // (its door is over the arch)
  oc6094b5: {
    before: [{ x: 0, z: 3.2 }],
    way: [{ x: 0, y: CELL, z: 1.6 }, { x: 0, y: CELL, z: UP_BY + 0.35 }, { x: 0, y: UPSTAIRS, z: UP_BY + 0.35 }, { x: 0, y: UPSTAIRS, z: 0 }],
    ladder: { x: 0, y: CELL, z: UP_BY, height: UPSTAIRS - CELL + 0.1 },
    seen: [
      { x: -0.65, y: UPSTAIRS, z: -0.77 }, { x: 0.65, y: UPSTAIRS, z: -0.77 }, { x: -0.33, y: UPSTAIRS, z: -0.2 }, { x: 0.33, y: UPSTAIRS, z: -0.2 },
      { x: 0, y: UPSTAIRS, z: -0.77 },
    ],
  },
};
