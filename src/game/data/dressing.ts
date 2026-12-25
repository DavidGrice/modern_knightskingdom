// What stands about in the rooms and in the worlds and is nobody's building: chests, crates and barrels, a throne, a table
// with its cups. What a place has is a list of `SetDown`s. The rooms' are in data/interiors.ts, a hideout's in
// data/hideouts.ts, the others here. components/world/Dressing.tsx draws a list; game/fixedSolids.ts has what of it stops
// whoever walks into it.
//
// None of it is given a size of its own. One of the original's models is as large as it is beside a minifigure
// (lib/scale.ts), what the game makes itself was made for one, and a banner is the catalogue's.
import { UNIT, type PieceHeight } from '@/lib/scale';
import { BUILDABLE_BY_ID, heightOf } from './buildables';

/** the room a thing takes as it stands at a turn of 0: its width, height and depth (metres) */
export type Size = readonly [w: number, h: number, d: number];

/** a model that can be set down */
export interface ModelThing {
  model: string;
  /** a piece of the catalogue has a height of its own (lib/scale.ts) */
  height?: PieceHeight;
  size: Size;
  /** its width and depth down where one walks, if it is wider above */
  foot?: readonly [w: number, d: number];
}

/** one of the original's, by the measures of its file (which data/dressing.test.ts holds against the file) */
const lifeSize = (file: string, w: number, h: number, d: number): ModelThing => (
  { model: `/assets/props/${file}.glb`, size: [w * UNIT, h * UNIT, d * UNIT] }
);

export const MODELS = {
  chest: lifeSize('scenery/l473800', 16, 19.2, 40),
  crate: lifeSize('scenery/l301500', 24, 17.6, 32),
  barrel: lifeSize('scenery/l248900', 16, 17.6, 16),
  goblet: lifeSize('castle_accessories/02_l626900', 8, 16, 8),
  gem: lifeSize('castle_accessories/00_l3015300', 8, 8.8, 8),
  /** the throne: gold, and no larger than any chair */
  throne: lifeSize('castle_accessories/10_l407900', 16, 19.2, 18),
  /** the lion on blue and white, hung from two pegs */
  crest: { model: BUILDABLE_BY_ID.banner.model!, height: heightOf('banner'), size: [2.4, 2.4, 0.5] },
  bush: lifeSize('scenery/l606400', 29.3, 41.6, 29.3),
  /** a man-high door of bars in its frame */
  barredDoor: lifeSize('windows_doors/12_l407100', 48, 67.2, 19.2),
  /** a panel of bars, to be stacked */
  lattice: lifeSize('windows_doors/06_l318500', 32, 19.2, 8),
  /** the Bull's red cloak, mask and weapons on a stand */
  armoury: lifeSize('buildings/oc6032b4', 56.3, 88, 35.6),
  siegeTower: { ...lifeSize('lab/oc6096b3', 153.6, 211.2, 155.6), foot: [128 * UNIT, 137 * UNIT] },
} satisfies Record<string, ModelThing>;

/** ...and what the game makes itself (each has its maker in Dressing.tsx) */
export const MADE = {
  /** its pole, a standard one of the original's; the flame stands on it */
  torch: [6.4 * UNIT, heightOf('torch'), 6.4 * UNIT],
  /** what a throne is raised on */
  dais: [7, 0.4, 3.4],
  table: [1.1, 0.7, 2.8],
  bench: [0.4, 0.4, 2.6],
  hay: [1.1, 0.6, 1],
  /** straw to sleep on */
  pallet: [0.9, 0.2, 1.9],
  /** rails to lean weapons and tools on (Rail.tsx) */
  weaponRail: [1.9, 2.5, 0.6],
  toolRail: [1.2, 1.7, 0.6],
} satisfies Record<string, Size>;

export type MadeName = keyof typeof MADE;
export type ThingName = keyof typeof MODELS | MadeName;

export const isMade = (what: ThingName): what is MadeName => what in MADE;
export const sizeOf = (what: ThingName): Size => (isMade(what) ? MADE[what] : MODELS[what].size);
/** its width and depth down where one walks */
export function footOf(what: ThingName): readonly [w: number, d: number] {
  const [w, , d] = sizeOf(what), thing: ModelThing | null = isMade(what) ? null : MODELS[what];
  return thing?.foot ?? [w, d];
}

/** One thing set down in a place: where its middle is, from the place's own, on its ground or `y` metres above it, and how
 *  far it is turned (a model's turn: at 0 its front is to the south). `mirrored` is for the second of a pair. */
export interface SetDown {
  what: ThingName;
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  mirrored?: boolean;
}

/** a pair of the crest, either side of the place's middle */
export const crests = (apart: number, z: number, y: number): SetDown[] => (
  [{ what: 'crest', x: -apart / 2, z, y }, { what: 'crest', x: apart / 2, z, y, mirrored: true }]
);

/** The King's court in the open air: the throne on a dais behind him and the Queen, who look north, the crest and a torch to
 *  either side of it. About the King. */
export const COURT: SetDown[] = [
  { what: 'dais', x: 0, z: 3.2 },
  { what: 'throne', x: 0, z: 3.5, y: MADE.dais[1], yaw: Math.PI },
  ...crests(4.5, 3.9, MADE.dais[1]),
  { what: 'torch', x: -4.6, z: 1.6 },
  { what: 'torch', x: 4.6, z: 1.6 },
];

/** John's stores, round him wherever he stands */
export const JOHNS_STORES: SetDown[] = [
  { what: 'chest', x: -3, z: -2.5, yaw: 0.4 },
  { what: 'crate', x: 3.5, z: -1, yaw: 1.2 },
  { what: 'barrel', x: 2.5, z: 2.5 },
  { what: 'barrel', x: -3.5, z: 2, yaw: 0.8 },
];

/** Cedric's camp, about the spot where he stands and looks north. The siege tower he is having built has a name of its own:
 *  it is the one thing in the camp that stops whoever walks into it. */
export const CEDRICS_TOWER: SetDown = { what: 'siegeTower', x: 8, z: 3.5 };
export const CEDRICS_CAMP: SetDown[] = [
  CEDRICS_TOWER,
  { what: 'chest', x: -2.5, z: 1.5, yaw: 0.3 },
  { what: 'crate', x: -3.6, z: 0.2, yaw: 1.1 },
  { what: 'barrel', x: -1.8, z: -1.2 },
  { what: 'bush', x: 3.4, z: 5.2 },
  { what: 'bush', x: -5, z: -3.5, yaw: 2 },
];
/** the bars he looks through once he is beaten: panels of lattice, three high, 0.4 m before him */
export const CEDRICS_BARS: SetDown[] = [0, 1, 2].flatMap((row) => [-0.5, 0.5].map((side): SetDown => (
  { what: 'lattice', x: side * MODELS.lattice.size[0], z: 2.1, y: row * MODELS.lattice.size[1] }
)));

/** what a guild has to show of its trade, about the middle of its hall, on the plinth */
export const GUILD_GOODS: SetDown[] = [
  { what: 'crate', x: -1, z: 0.7, yaw: 0.5 },
  { what: 'barrel', x: 1.2, z: 0.5 },
];

/** what a market stall sells, on the ground behind its counter and on it (Buildings.tsx) */
export const STALL_GOODS: SetDown[] = [
  { what: 'barrel', x: -0.66, z: -0.27 },
  { what: 'barrel', x: 0.66, z: -0.27 },
  { what: 'goblet', x: -0.7, z: 0.6, y: 0.9 },
  { what: 'goblet', x: -0.25, z: 0.65, y: 0.9 },
  { what: 'gem', x: 0.6, z: 0.6, y: 0.9 },
];
