// What stands about in the rooms and in the worlds and is nobody's building: chests, crates and barrels, a throne, a table
// with its cups. What a place has is a list of `SetDown`s. The rooms' are in data/interiors.ts, a hideout's in
// data/hideouts.ts, the others here; which of them are in a world, and where, is game/scenery.ts's to say.
// components/world/Dressing.tsx draws a list; it is solid as its models are (game/solids.ts).
//
// None of it is given a size of its own. One of the original's models is as large as it is beside a minifigure
// (lib/scale.ts), what the game makes itself was made for one, and a piece of the catalogue is as large as that says.
import { UNIT } from '@/lib/scale';
import { ringAngles } from '@/lib/geometry';
import type { Size } from '../types';
import { BUILDABLE_BY_ID, heightOf } from './buildables';
import { layOut, type Build } from './builds';
import { BENCH, BURNT_STORES, BURNT_TENT, HAY_BALE, ridgeTent, ROUND_TENT } from './campBuilds';
import { drawnAt, type ModelFile } from './modelSizes';
import { BATTLE_DOME } from './world';

/** a model that can be set down */
export interface ModelThing { model: string; size: Size }

const lifeSize = (file: ModelFile): ModelThing => drawnAt(file, UNIT);

export const MODELS = {
  chest: lifeSize('scenery/l473800'),
  crate: lifeSize('scenery/l301500'),
  barrel: lifeSize('scenery/l248900'),
  goblet: lifeSize('castle_accessories/02_l626900'),
  gem: lifeSize('castle_accessories/00_l3015300'),
  /** the throne: gold, and no larger than any chair */
  throne: lifeSize('castle_accessories/10_l407900'),
  bush: lifeSize('scenery/l606400'),
  /** a man-high door of bars in its frame */
  barredDoor: lifeSize('windows_doors/12_l407100'),
  /** a panel of bars, to be stacked */
  lattice: lifeSize('windows_doors/06_l318500'),
  /** the Bull's red cloak, mask and weapons on a stand */
  armoury: lifeSize('buildings/oc6032b4'),
  siegeTower: lifeSize('lab/oc6096b3'),
  /** a pennant on its pole, which stands 0.54 m to the west of the middle of the model */
  flag: lifeSize('castle_accessories/06_l449500'),
  /** a bridge for two to fight on, and a stand of flags, shields and halberds for whoever looks on */
  duelBridge: lifeSize('buildings/oc6095b5'),
  honourStand: lifeSize('buildings/oc6095b4'),
  /** the castles of the worlds, and what is about them (data/castles.ts): the hill that one stands on, whose drawbridge leads
   *  up to the keep on it, and the keep with the gate... */
  castleHill: lifeSize('buildings/oc6098-1'),
  castleKeep: lifeSize('buildings/oc6098-2'),
  /** ...towers for its corners, */
  catapultTower: lifeSize('buildings/oc6098-3'),
  plainTower: lifeSize('buildings/oc6098-4'),
  crossbowTower: lifeSize('buildings/oc6098-5'),
  ornateTower: lifeSize('buildings/oc6098-6'),
  /** walls, their corners, and what stands on those, */
  lowWall: lifeSize('buildings/mc005'),
  buttressedWall: lifeSize('buildings/mc007'),
  windowedWall: lifeSize('buildings/mc008'),
  smallCorner: lifeSize('buildings/mc001'),
  bandedCorner: lifeSize('buildings/mc002'),
  wallTurret: lifeSize('buildings/mc003'),
  wallCorner: lifeSize('buildings/mc004'),
  /** and a bridge, a cannon, and powder */
  riverBridge: lifeSize('buildings/oc6096b5'),
  cannon: lifeSize('lab/oc6096b4'),
  powderMine: lifeSize('lab/l4105278'),
  powderCharge: lifeSize('lab/l394101'),
} satisfies Record<string, ModelThing>;

/** ...what is laid of its loose bricks (campBuilds.ts): a tent in the colour of its cloth */
export const LAID = {
  bench: () => BENCH,
  hay: () => HAY_BALE,
  /** a ridge tent, open to the south */
  tent: ridgeTent,
  /** ...and a knight's round one */
  roundTent: () => ROUND_TENT,
  /** what is left of a tent, and of a pile of crates and barrels, once it has burnt */
  burntTent: () => BURNT_TENT,
  burntStores: () => BURNT_STORES,
} satisfies Record<string, (colour?: string) => Build>;
export type LaidName = keyof typeof LAID;
const sizesOf = <K extends string>(of: Readonly<Record<K, () => Build>>) => (
  Object.fromEntries(Object.entries<() => Build>(of).map(([what, build]) => [what, layOut(build()).size])) as Record<K, Size>
);

/** ...and with that, what the game makes itself or has as a piece of the catalogue (each of these has its maker in Dressing.tsx) */
export const MADE = {
  ...sizesOf(LAID),
  /** the lion on blue and white, hung from two pegs */
  crest: BUILDABLE_BY_ID.banner.size,
  /** its pole, a standard one of the original's; the flame stands on it */
  torch: [6.4 * UNIT, heightOf('torch'), 6.4 * UNIT],
  /** what a throne is raised on */
  dais: [7, 0.4, 3.4],
  table: [1.1, 0.7, 2.8],
  /** straw to sleep on */
  pallet: [0.9, 0.2, 1.9],
  /** rails to lean weapons and tools on (Rail.tsx) */
  weaponRail: BUILDABLE_BY_ID.weapons_rack.size,
  toolRail: [1.2, 1.7, 0.6],
  /** the floor of an open hall */
  plinth: [5.4, 0.24, 4.2],
  /** a strip of cloth on a pole, whose size this is */
  pennant: [0.12, 3, 0.12],
  /** round stones for a siege engine, piled up */
  shot: [1.2, 1.1, 1.12],
  /** a panel of a wall round a ring, and a round post in it, half as high again as a man (its cap is wider than this) */
  ringWall: [2.3, 1.8, 0.4],
  post: [0.9, 2.58, 0.9],
  /** a flat stone that the end of a drawbridge or of a ramp lies against: what a horse sets its feet on first */
  sill: [2.1, 0.15, 0.55],
} satisfies Record<string, Size>;

export type MadeName = keyof typeof MADE;
export type ThingName = keyof typeof MODELS | MadeName;

export const isMade = (what: ThingName): what is MadeName => what in MADE;
export const isLaid = (what: ThingName): what is LaidName => what in LAID;
export const sizeOf = (what: ThingName): Size => (isMade(what) ? MADE[what] : MODELS[what].size);

/** One thing set down in a place: where its middle is, from the place's own, on its ground or `y` metres above it, and how
 *  far it is turned (a model's turn: at 0 its front is to the south). `mirrored` is for the second of a pair; `colour` is
 *  the cloth's, of a tent or a pennant; and `open` says of a drawbridge or a castle's gate whether one can go in by it. */
export interface SetDown {
  what: ThingName;
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  mirrored?: boolean;
  colour?: string;
  open?: boolean;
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

/** Cedric's camp, about the spot where he stands and looks north, and the siege tower he is having built */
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

/** A guild's hall, in the open: its floor, with something of its trade on it, and two pennants in its colour on the side
 *  where one comes in, which is the north. */
export const guildHall = (colour: string): SetDown[] => [
  { what: 'plinth', x: 0, z: 0 },
  { what: 'pennant', x: -2.4, z: -1.8, y: MADE.plinth[1], colour },
  { what: 'pennant', x: 2.4, z: -1.8, y: MADE.plinth[1], colour },
  { what: 'crate', x: -1, z: 0.7, y: MADE.plinth[1], yaw: 0.5 },
  { what: 'barrel', x: 1.2, z: 0.5, y: MADE.plinth[1] },
];

/** the original's pennant with its pole on a spot, at a height */
export const flagOn = (x: number, z: number, y = 0): SetDown => ({ what: 'flag', x: x + 0.54, y, z });

/** a spot of the ring round the Battle Dome, so many radians from the north of it, to the east */
const onRing = (angle: number) => ({ x: Math.sin(angle) * BATTLE_DOME.radius, z: -Math.cos(angle) * BATTLE_DOME.radius });
/** ...which is open for so many to either side of the north: the way in */
const WAY_IN = 0.35;
/** Princess Storm's Battle Dome, about its middle: walls round it, posts with pennants either side of the way in and on the
 *  three other sides, and to the west and the east the stand of honour and the bridge, with the ring free between them */
export const DOME: SetDown[] = [
  ...ringAngles(22, WAY_IN).map((angle): SetDown => ({ what: 'ringWall', ...onRing(angle), yaw: -angle })),
  ...[-WAY_IN, WAY_IN, Math.PI / 2, Math.PI, Math.PI * 1.5].map(onRing).flatMap(({ x, z }): SetDown[] => [
    { what: 'post', x, z }, flagOn(x, z, MADE.post[1]),
  ]),
  { what: 'duelBridge', x: 4.5, z: 0, yaw: -Math.PI / 2 },
  { what: 'honourStand', x: -4.5, z: 0, yaw: Math.PI / 2 },
];

/** The camp of whoever lays siege to a stronghold, about its marker, away from the gate that it is before (that is to the
 *  south of it, before it is turned): the tent where crews are hired, and what the engines throw. */
export const SIEGE_TENT: SetDown = { what: 'roundTent', x: -1.5, z: 4, yaw: Math.PI };
export const SIEGE_CAMP: SetDown[] = [SIEGE_TENT, flagOn(SIEGE_TENT.x, SIEGE_TENT.z, MADE.roundTent[1]), { what: 'shot', x: 2.2, z: 3.2 }];

/** what a market stall sells, on the ground behind its counter and on it (Buildings.tsx) */
export const STALL_GOODS: SetDown[] = [
  { what: 'barrel', x: -0.66, z: -0.27 },
  { what: 'barrel', x: 0.66, z: -0.27 },
  { what: 'goblet', x: -0.7, z: 0.6, y: 0.9 },
  { what: 'goblet', x: -0.25, z: 0.65, y: 0.9 },
  { what: 'gem', x: 0.6, z: 0.6, y: 0.9 },
];
