// What stands about in the rooms and in the worlds and is nobody's building: chests, crates and barrels, a throne, a table
// with its cups. What a place has is a list of `SetDown`s. The rooms' are in data/interiors.ts, a hideout's in
// data/hideouts.ts, the others here; which of them are in a world, and where, is game/scenery.ts's to say.
// components/world/Dressing.tsx draws a list; it is solid as its models are (game/solids.ts).
//
// None of it is given a size of its own. One of the original's models is as large as it is beside a minifigure
// (lib/scale.ts), what the game makes itself was made for one, and a piece of the catalogue is as large as that says.
import { memoEach } from '@/lib/memo';
import type { Livery } from '@/lib/livery';
import { UNIT } from '@/lib/scale';
import type { Size } from '../types';
import { BUILDABLE_BY_ID, heightOf } from './buildables';
import { BROWN, just, layOut, type Build } from './builds';
import { BENCH, BURNT_STORES, BURNT_TENT, CAMPFIRE, HAY_BALE, ridgeTent, ROUND_TENT } from './campBuilds';
import { LONG_TABLE } from './farmBuilds';
import { BAR, DAIS, FIREPLACE, FLAGPOLE, GREAT_DAIS, HALL_FLOOR, PILLAR, railOf, RING_PILLAR, RING_POST, RING_WALL, SILL, STRAW_BED, TABLE } from './hallBuilds';
import { MILLSTONES } from './landmarkBuilds';
import { CAIRN, DOCK, SIGN, SPRING } from './landBuilds';
import { drawnAt, type ModelFile } from './modelSizes';
import { COUNTER } from './workBuilds';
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
  /** a length of wooden rail */
  rail: lifeSize('scenery/l607900'),
  /** the Bull's red cloak, mask and weapons on a stand */
  armoury: lifeSize('buildings/oc6032b4'),
  siegeTower: lifeSize('lab/oc6096b3'),
  /** ...and the rest of what he goes to war with: the ram with the bull's head, a catapult, a thrower of stones, a cart with blades on
   *  its wheels; and the bull on a flag that is cut like flames, on a pole of its own */
  ram: lifeSize('lab/oc6096-1'),
  catapult: lifeSize('lab/oc6096-4'),
  stoneThrower: lifeSize('lab/oc6096-3'),
  bladeCart: lifeSize('oc4807'),
  bullFlag: lifeSize('castle_accessories/08_l7253400'),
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

const PENNANT = just('castle_accessories/06_l449500', UNIT);
const BARRED_DOOR = just('windows_doors/12_l407100', UNIT, BROWN), LATTICE = just('windows_doors/06_l318500', UNIT, BROWN);
const dyed = memoEach((colour: string): Build => ({ ...PENNANT, of: PENNANT.of.map((brick) => ({ ...brick, colour })) }));

/** ...what is laid of its loose bricks (campBuilds.ts, hallBuilds.ts, landBuilds.ts), some of it in a colour that one can choose */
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
  /** what a throne is raised on */
  dais: () => DAIS,
  /** ...and the one of the great hall, and what holds that up */
  greatDais: () => GREAT_DAIS,
  pillar: () => PILLAR,
  table: () => TABLE,
  /** ...and with a bench on either side, laid for four (tables.ts has the seats) */
  longTable: () => LONG_TABLE,
  bar: () => BAR,
  /** straw to sleep on */
  pallet: () => STRAW_BED,
  /** the floor of an open hall */
  plinth: () => HALL_FLOOR,
  /** the original's pennant on its pole, which stands 0.54 m to the west of the middle of it, blue and gold or all of a colour;
   *  and a pole to raise it on */
  flag: (colour?: string) => (colour ? dyed(colour) : PENNANT),
  flagpole: () => FLAGPOLE,
  /** a panel of a wall round a ring, the pillar between two of them, and a post for a flag, half as high again as a man */
  ringWall: () => RING_WALL,
  ringPillar: () => RING_PILLAR,
  post: () => RING_POST,
  /** a man-high door of bars in its frame, and a panel of bars to be stacked, as dark as each other */
  barredDoor: () => BARRED_DOOR,
  lattice: () => LATTICE,
  /** a flat stone that the end of a drawbridge or of a ramp lies against: what a horse sets its feet on first */
  sill: () => SILL,
  /** what stands on the homestead's land (landBuilds.ts) */
  signpost: () => SIGN,
  dock: () => DOCK,
  spring: () => SPRING,
  cairn: () => CAIRN,
  /** what the mill grinds with */
  millstones: () => MILLSTONES,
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
  /** a campfire that burns, as wide as its stones and as high as one steps over (Campfire.tsx) */
  campfire: layOut(CAMPFIRE).size,
  /** a fireplace with a fire in it (Fireplace.tsx) */
  fireplace: layOut(FIREPLACE).size,
  /** rails to lean weapons and tools on (Rail.tsx) */
  weaponRail: BUILDABLE_BY_ID.weapons_rack.size,
  toolRail: [layOut(railOf(4)).size[0], 1.7, 0.6],
  /** round stones for a siege engine, piled up */
  shot: [1.2, 1.1, 1.12],
} satisfies Record<string, Size>;

export type MadeName = keyof typeof MADE;
export type ThingName = keyof typeof MODELS | MadeName;

export const isMade = (what: ThingName): what is MadeName => what in MADE;
export const isLaid = (what: ThingName): what is LaidName => what in LAID;
export const sizeOf = (what: ThingName): Size => (isMade(what) ? MADE[what] : MODELS[what].size);

/** One thing set down in a place: where its middle is, from the place's own, on its ground or `y` metres above it, and how
 *  far it is turned (a model's turn: at 0 its front is to the south). `mirrored` is for the second of a pair; `colour` is
 *  the cloth's, of a tent or a pennant; `open` says of a drawbridge or a castle's gate whether one can go in by it; and `livery`
 *  whose colors one of the original's models is in, if not in its own (lib/livery.ts). */
export interface SetDown {
  what: ThingName;
  x: number;
  z: number;
  y?: number;
  yaw?: number;
  mirrored?: boolean;
  colour?: string;
  open?: boolean;
  livery?: Livery;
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
  { what: 'campfire', x: 3.4, z: -2.4 },
  { what: 'bush', x: 3.4, z: 5.2 },
  { what: 'bush', x: -5, z: -3.5, yaw: 2 },
];
/** the bars he looks through once he is beaten: panels of lattice, three high, 0.4 m before him */
export const CEDRICS_BARS: SetDown[] = [0, 1, 2].flatMap((row) => [-0.5, 0.5].map((side): SetDown => (
  { what: 'lattice', x: side * MADE.lattice[0], z: 2.1, y: row * MADE.lattice[1] }
)));

/** The torch of somebody who is at their post all night, to their right and a little behind them: so one sees them from afar, and
 *  sees their face as one talks to them. About them, as they look north. */
export const POST_TORCH = { x: 1.9, z: 0.6 } as const;

/** the two colours that flags and tents are dyed in for a festive day: the red and the blue of the two ends of a tilt */
export const FESTIVE = { red: '#b03a2e', blue: '#2e5fb0' } as const;

/** the original's pennant with its pole on a spot, at a height */
export const flagOn = (x: number, z: number, y = 0, colour?: string): SetDown => ({ what: 'flag', x: x + 0.54, y, z, ...(colour && { colour }) });
/** ...and raised on a pole of its own, higher than whoever rides by, in a colour */
export const pennantOn = (x: number, z: number, y: number, colour: string): SetDown[] => (
  [{ what: 'flagpole', x, z, y }, flagOn(x, z, y + MADE.flagpole[1], colour)]
);

/** A guild's hall, in the open: its floor, with something of its trade on it and a torch in either corner at the back, and two
 *  pennants in its colour on the side where one comes in, which is the north. */
export const guildHall = (colour: string): SetDown[] => [
  { what: 'plinth', x: 0, z: 0 },
  ...[-2.4, 2.4].flatMap((x) => pennantOn(x, -1.8, MADE.plinth[1], colour)),
  { what: 'crate', x: -1, z: 0.7, y: MADE.plinth[1], yaw: 0.5 },
  { what: 'barrel', x: 1.2, z: 0.5, y: MADE.plinth[1] },
  ...[-2.4, 2.4].map((x): SetDown => ({ what: 'torch', x, z: 1.8, y: MADE.plinth[1] })),
];

/** The wall round the Battle Dome: so many panels, each from one pillar to the next, and so many radians of the ring. What is
 *  left of the ring is the way in, on the north. */
const PANELS = 20, EACH = 2 * Math.asin((MADE.ringWall[0] + MADE.ringPillar[0]) / 2 / BATTLE_DOME.radius);
/** a spot of the ring, so many panels from its south, to the west */
const onRing = (panels: number, radius: number = BATTLE_DOME.radius) => ({ x: -Math.sin(panels * EACH) * radius, z: Math.cos(panels * EACH) * radius });
/** Princess Storm's Battle Dome, about its middle: walls round it, with pillars between them, posts with pennants in place of
 *  the pillars either side of the way in and on the three other sides, and to the west and the east the stand of honour and
 *  the bridge, with the ring free between them. Two torches show the way in, and two stand behind her. */
export const DOME: SetDown[] = [
  ...Array.from({ length: PANELS }, (_, i) => i + 0.5 - PANELS / 2).map((at): SetDown => (
    { what: 'ringWall', ...onRing(at, BATTLE_DOME.radius * Math.cos(EACH / 2)), yaw: -at * EACH }
  )),
  ...Array.from({ length: PANELS + 1 }, (_, i) => i - PANELS / 2).flatMap((at): SetDown[] => {
    const spot = { ...onRing(at), yaw: -at * EACH };
    return [-10, -6, 0, 6, 10].includes(at) ? [{ what: 'post', ...spot }, flagOn(spot.x, spot.z, MADE.post[1])] : [{ what: 'ringPillar', ...spot }];
  }),
  ...[-10, 10].map((at): SetDown => ({ what: 'torch', ...onRing(at, BATTLE_DOME.radius + 1.3) })),
  ...[-3.2, 3.2].map((x): SetDown => ({ what: 'torch', x, z: 6 })),
  { what: 'duelBridge', x: 4.5, z: 0, yaw: -Math.PI / 2 },
  { what: 'honourStand', x: -4.5, z: 0, yaw: Math.PI / 2 },
];

/** The lists at the Tourney Grounds on a feast day, about the middle of the rail (tilt/feastDay.ts): on their west side, for whoever
 *  comes by the road from the east, a stand of honour with benches before it and beside it, a table and barrels and the blue tents
 *  to the north, the red tent of whoever has come from Cedric's side to the south. Pennants and torches on both sides, red in the
 *  half where the player sets out and blue in the other. The way of the horses stays free. */
const BENCHES = [[-4.9, 0], [-4.9, 4.2], [-4.9, -4.2], [-4.9, 8.4], [-4.9, -8.4], [-6.8, 8.4], [-6.8, -8.4]] as const;
/** the seats on them, one on either half of each, and the best ones first */
export const LISTS_SEATS: readonly { x: number; z: number }[] = [-0.7, 0.7].flatMap((aside) => BENCHES.map(([x, z]) => ({ x, z: z + aside })));
/** where somebody stands with a cup in their hand, and the barrel that they stand at */
export const LISTS_BARREL = { x: -6.4, z: -13.4 };
export const LISTS_STANDING: readonly { x: number; z: number }[] = [-1.5, 1.5].map((aside) => ({ x: LISTS_BARREL.x, z: LISTS_BARREL.z + aside }));
export const LISTS_ON_A_FEAST_DAY: SetDown[] = [
  { what: 'honourStand', x: -9.4, z: 0, yaw: Math.PI / 2 },
  ...BENCHES.map(([x, z]): SetDown => ({ what: 'bench', x, z })),
  ...[-3.7, 3.7].flatMap((x) => [
    ...[-14.5, -10.8, 10.8, 14.5].flatMap((z) => pennantOn(x, z, 0, z < 0 ? FESTIVE.red : FESTIVE.blue)),
    ...[-6.3, 6.3].map((z): SetDown => ({ what: 'torch', x, z })),
  ]),
  { what: 'barrel', ...LISTS_BARREL },
  { what: 'barrel', x: LISTS_BARREL.x - 1, z: LISTS_BARREL.z, yaw: 0.7 },
  { what: 'longTable', x: -6.6, z: -17.8 },
  { what: 'roundTent', x: -11, z: -8.4, yaw: Math.PI / 2 },
  { what: 'tent', x: -11, z: -13.4, yaw: Math.PI / 2, colour: FESTIVE.blue },
  { what: 'tent', x: -11, z: 14, yaw: Math.PI / 2, colour: FESTIVE.red },
  { what: 'weaponRail', x: -11, z: -17.3, yaw: Math.PI / 2 },
  ...[18, 19.6].map((z): SetDown => ({ what: 'hay', x: -10.8, z, yaw: z })),
];
/** where whoever has come to ride against the player waits, before the red tent, and his horse beside him */
export const LISTS_WAITING: readonly { x: number; z: number; horse: { x: number; z: number } }[] = [
  { x: -6.6, z: 12.6, horse: { x: -8.2, z: 17.6 } }, { x: -6.6, z: 15.2, horse: { x: -8.2, z: 19.8 } },
];

/** The camp of whoever lays siege to a stronghold, about its marker, away from the gate that it is before (that is to the
 *  south of it, before it is turned): the tent where crews are hired, what the engines throw, and a fire. */
export const SIEGE_TENT: SetDown = { what: 'roundTent', x: -1.5, z: 4, yaw: Math.PI };
export const SIEGE_CAMP: SetDown[] = [SIEGE_TENT, flagOn(SIEGE_TENT.x, SIEGE_TENT.z, MADE.roundTent[1]), { what: 'shot', x: 2.2, z: 3.2 }, { what: 'campfire', x: -3.7, z: 0.4 }];

/** what a market stall has on its counter (components/world/Workplaces.tsx) */
export const STALL_GOODS: SetDown[] = [
  { what: 'goblet', x: -0.6, z: 0.7, y: COUNTER },
  { what: 'goblet', x: -0.2, z: 0.7, y: COUNTER },
  { what: 'gem', x: 0.55, z: 0.7, y: COUNTER },
];
