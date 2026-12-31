// The wild places: those of the game's own that lie in the open country as it is, on its hills and its shores, and make something of
// them. (The Queen's Gardens and the Jewel Deeps lie on land of their own, in a square that the country comes down to.) Each of them is one
// plan of this form (wilds/<place>/plan.ts), and all who ask what is there ask the list of them (wilds/index.ts): the ground
// (land.ts), what is drawn (components/places/WildPlace.tsx), what is solid (ownPlaces.ts), the maps and the picture on the travel map.
//
// Told from the middle of the place, x to the east and z to the south: bricks in studs and plates, as they always are, and all else in
// metres.
import type { LandKind, Built } from '@/lib/land';
import type { Brick } from '../data/builds';
import type { SetDown } from '../data/dressing';
import type { MapSpot } from './spots';
import type { ModelFile } from '../data/modelSizes';
import type { Place } from '../data/places';

/** one of the original's bricks, but a giant's: it stands at (x, z) with its foot at the height `y` (metres), so many times as large as a
 *  brick is */
export interface Giant {
  what: ModelFile;
  x: number;
  y: number;
  z: number;
  /** as three turns it, by any angle */
  yaw: number;
  scale: number;
  colour: string;
  /** its top is worn smooth: it has no studs, and one can walk on it */
  worn?: true;
  /** it is one of the leaves of a tree: it has no studs either, nobody is stopped by it, and on a map it is no wall */
  leaves?: true;
}
/** the spots that a way goes by */
type Way = readonly (readonly [x: number, z: number])[];
/** how high the ground of the place is at a spot (metres) */
export type Heights = (x: number, z: number) => number;

/** a color as strong as light is (not as a screen counts) */
export type Ground = readonly [red: number, green: number, blue: number];

/** still water that is not the country's own: a rectangle of it, or a round one if it has no depth `d`, as high as `y` */
export interface Pool { x: number; y: number; z: number; w: number; d?: number; colour?: string; opacity?: number }

export interface Stands { x: number; z: number; yaw: number; scale: number }

export interface WildPlace {
  /** How high the land is made at a spot, where the open country would have it at `y`. It goes over into that near the edge of the
   *  square by itself. */
  shape: (x: number, z: number, y: number) => number;
  /** What lies on the grass at a spot that is so high: each color with how much of it there is (0 to 1), one over the other. The
   *  country's own (its sand at the shore, its dry patches) is under them. */
  soil?: (x: number, z: number, y: number) => readonly (readonly [Ground, number])[];
  /** ...and what that is on a map, where it is not what the country's is */
  kind?: (x: number, z: number, y: number) => LandKind | null;
  /** a side of the squares that its ground is made of (metres; a whole number of them goes into the country's 4) */
  fine: 1 | 2 | 4;
  /** all that is laid of bricks. Worked out when somebody first asks */
  bricks: (groundY: Heights) => readonly Brick[];
  /** those of them that are to be seen from afar, when the rest is not there yet: few, and high */
  landmarks?: () => readonly Brick[];
  giants?: (groundY: Heights) => readonly Giant[];
  /** (only what stands in the open; none within 12 m of the edge) */
  trees?: () => { tall: readonly Stands[]; low: readonly Stands[] };
  /** where a traveller comes in, and the way there from the gate in the edge of its square (realm/lines.data.ts) */
  arrival: Place;
  wayIn: Way;
  /** ...and those that go on from there */
  ways: readonly Way[];
  pools?: readonly Pool[];
  /** each on the ground where it stands, or at the height it has (`y`, over the middle's 0) */
  dressing?: () => readonly SetDown[];
  /** what is built, for the maps (the giants' bricks are on them without a word), and what has a name there */
  built?: readonly Built[];
  names?: readonly MapSpot[];
  /** from where the travel map's picture is drawn: turned so far (radians) from straight north, looking down so steeply, at this spot, and
   *  so many metres of it across */
  view: { turn: number; down: number; x: number; y: number; z: number; wide: number };
}
