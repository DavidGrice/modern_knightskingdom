// How a settlement grows: the phases it goes through, from a camp to a city; what each of them takes and gives; and what is built for
// each, and where. (What it does with that is game/growing.ts's: this is a list.)
//
// A settlement keeps how far it has come as `growthTier` (types/world.ts), the place of its phase in this list: 0 as it is founded.
import type { ItemId, Settlement } from '../types';
import { SETTLEMENT_FOUNDING } from './settlements';
import { townHouse } from './townBuilds';

/** what one has to have found out elsewhere first: how to build such a thing */
export type Drawing = 'fort' | 'harbor';

export interface Phase {
  /** what such a place is called, with its article */
  name: string;
  /** what one is told who asks what would come of it */
  brings: string;
  /** what it takes to get there from the one before: so many people who live there, goods, and a level in building */
  needs: { folk: number; goods: Partial<Record<ItemId, number>>; building?: number; drawing?: Drawing };
  /** no more people live there, and no more guards keep watch, than so many */
  folk: number;
  guards: number;
  /** what it makes of its own in a day (GOODS says of what) */
  makes: number;
  /** raiders who lie around it have it after so many days */
  holds: number;
}

/** As far as they are built. (The first errand after the founding brings a settlement to the second by itself: data/settlements.ts.) */
export const PHASES: readonly Phase[] = [
  { name: 'a camp', brings: '', needs: { folk: 0, goods: {} }, folk: 6, guards: 4, makes: 0, holds: 2 },
  { name: 'a farmstead', brings: 'huts, a field, a well and a paddock', needs: { folk: 0, goods: {} }, folk: 6, guards: 4, makes: 0, holds: 2 },
  { name: 'a hamlet', brings: 'cottages, a windmill, a stable and a pond, and a wall of stakes round it all', needs: { folk: 6, goods: { plank: 40, stone: 20 } }, folk: 8, guards: 5, makes: 2, holds: 2 },
  { name: 'a village', brings: 'a tavern, a smithy, a market stall, an infirmary and a chapel, and more cottages', needs: { folk: 8, goods: { plank: 60, stone: 60 }, building: 3 }, folk: 10, guards: 6, makes: 4, holds: 3 },
  { name: 'a fort', brings: 'walls of stone with the Lion Gate in them, a weapons tower, a jail and two crossbow stations, and the first houses before the walls', needs: { folk: 10, goods: { plank: 40, stone: 160, iron_bar: 10 }, drawing: 'fort' }, folk: 12, guards: 7, makes: 6, holds: 3 },
  { name: 'a market town', brings: "a fountain, three more market stalls, a storehouse, a scribe's house, lanterns and more houses", needs: { folk: 12, goods: { plank: 120, stone: 120 }, building: 5 }, folk: 14, guards: 8, makes: 8, holds: 3 },
  { name: 'a river port', brings: "a river with a quay, a trader's ship and three bridges, a water mill, a lighthouse, a ravens' tower and the houses of the harbor", needs: { folk: 14, goods: { plank: 160, stone: 80, iron_bar: 20 }, drawing: 'harbor' }, folk: 16, guards: 9, makes: 10, holds: 4 },
];

/** what each settlement makes of its own, once it makes anything */
export const GOODS: Readonly<Record<string, ItemId>> = { 'template-08': 'wheat', 'template-07': 'iron_ore', 'template-04': 'plank' };

/** The places that grow: those that somebody founded. (The Rival Castle, taken in the war, stays what it is.) */
export const grows = (world: string): boolean => world in SETTLEMENT_FOUNDING;
/** what holds for a settlement now; for one that does not grow, what holds for a camp */
export const phaseOf = (world: string, tier = 0): Phase => PHASES[grows(world) ? Math.min(tier, PHASES.length - 1) : 0];

/** its stores hold what it makes in so many days */
export const STORED = 5;
/** how much of its own it has made since that was last fetched */
export const madeIn = (world: string, s: Pick<Settlement, 'growthTier' | 'fetched'>, day: number): number => (
  phaseOf(world, s.growthTier).makes * Math.min(STORED, Math.max(0, day - (s.fetched ?? day)))
);

/** A piece that is built for a phase: which, how far to the right and to the front of the middle (metres, as one looks from the back at a
 *  place whose gate is in front), and by how many quarters it is turned. */
export interface Planned {
  type: string;
  x: number;
  z: number;
  rot: 0 | 1 | 2 | 3;
  /** it lies out before the walls, on whatever level ground there is (otherwise it is on the plot) */
  out?: true;
  /** it stands just there or nowhere: a length of the wall */
  fixed?: true;
  /** it stands on the lowest ground under it, however much higher that is elsewhere: a wall of stone */
  sunk?: true;
  /** the ends of what is beside it are in it */
  joins?: true;
}

/** how far out the wall of stakes is, and how many lengths of it are on a side, 4 m each: the last ones cross at the corners */
const WALL = 13;
const LENGTHS = [-12, -8, -4, 0, 4, 8, 12];
const wall: Planned[] = [
  ...LENGTHS.flatMap((a): Planned[] => [{ type: 'palisade', x: a, z: -WALL, rot: 0, fixed: true }, { type: 'palisade', x: -WALL, z: a, rot: 1, fixed: true }, { type: 'palisade', x: WALL, z: a, rot: 1, fixed: true }]),
  // (in front the middle one is the way in)
  ...LENGTHS.map((a): Planned => ({ type: a ? 'palisade' : 'stake_gate', x: a, z: WALL, rot: 0, fixed: true })),
];

/** The wall of a fort, of stone, a little further out than the stakes were: a corner at each end, three lengths of 8 m along a side, and
 *  in front the Lion Gate between two. At the back a smaller gate is between two
 *  towers, which take in the ends of the wall. */
const FORT = { x: 15, z: 14 };
/** how far out the walls stand at the most: what lies out before them keeps so far off from the first */
export const OUTER = 18;
/** the first phase with walls of stone */
export const FORTIFIED = 4;
const stone = { fixed: true, sunk: true } as const;
const fort: Planned[] = [
  ...[-1, 1].flatMap((a) => [
    ...[-1, 1].map((b): Planned => ({ type: 'mc004', x: a * FORT.x, z: b * FORT.z, rot: 0, ...stone })),
    ...[-8, 0, 8].map((z): Planned => ({ type: 'mc005', x: a * FORT.x, z, rot: a > 0 ? 1 : 3, ...stone })),
    { type: 'mc005', x: 9 * a, z: FORT.z, rot: 0, ...stone }, { type: 'mc005', x: 9 * a, z: -FORT.z, rot: 2, ...stone }, { type: 'mc004', x: 4 * a, z: -FORT.z, rot: 0, ...stone, joins: true },
  ] satisfies Planned[]),
  { type: 'gate', x: 0, z: -FORT.z, rot: 2, fixed: true }, { type: 'lion_gate', x: 0, z: FORT.z, rot: 0, fixed: true },
];

/** how far to the right the middle of the river is: out past the houses on that side */
const RIVER = 33;
/** the phase in which it comes, and the line on that side that whatever is built before it does not go over */
export const AFLOAT = 6, QUAYSIDE = 25;
/** ...and the lines on the other sides, where the walls of a city will be one day */
export const CITY = { left: -25.6, back: -25.4, front: 31.2 };

/** What is built for each phase, in the order in which it goes up. Houses stand along the wall with their doors to the middle, where
 *  the fire is, the flag, and whoever founded it. */
export const PLANS: readonly (readonly Planned[])[] = [
  [
    { type: 'tent', x: -6.4, z: -3.4, rot: 1 }, { type: 'tent', x: 0, z: -6.6, rot: 0 }, { type: 'tent', x: 6.2, z: -5.6, rot: 3 }, { type: 'campfire', x: -3, z: 4.6, rot: 0 },
    { type: 'barrel', x: 3.6, z: -3.6, rot: 0 }, { type: 'barrel', x: 4.6, z: -3, rot: 0 },
  ],
  [
    { type: 'hut', x: -10.4, z: 1, rot: 1 }, { type: 'hut', x: 10.4, z: 1, rot: 3 }, { type: 'hut', x: -5, z: -10.6, rot: 0 }, { type: 'hut', x: -10.4, z: 5, rot: 1 },
    { type: 'well', x: 6, z: 2.4, rot: 0 }, { type: 'stockpile', x: 5.6, z: 6.2, rot: 0 },
    ...[0, 1, 2].flatMap((i) => [0, 1].map((k): Planned => ({ type: 'farmplot', x: -17 + 2 * i, z: 19.5 + 2 * k, rot: 0, out: true }))),
    { type: 'paddock', x: 14, z: 21.8, rot: 0, out: true },
  ],
  [
    ...wall,
    { type: 'cottage', x: 5, z: -10.6, rot: 0 }, { type: 'stone_cottage', x: 10.4, z: -4, rot: 3 }, { type: 'cottage', x: -10.4, z: -4, rot: 1 },
    { type: 'long_table', x: -6, z: 7.4, rot: 0 }, { type: 'stable', x: 22, z: 21.6, rot: 0, out: true },
    { type: 'windmill', x: -21.5, z: 9, rot: 0, out: true }, { type: 'swan_pond', x: -22, z: 23, rot: 0, out: true },
  ],
  [
    { type: 'tavern', x: 10.2, z: 6.2, rot: 3 }, { type: 'forge', x: 5.4, z: 10.4, rot: 2 }, { type: 'market_stall', x: -6.4, z: -3.4, rot: 1 },
    { type: 'infirmary', x: 0, z: -9.6, rot: 0 }, { type: 'cottage', x: -10.2, z: -10.2, rot: 0 }, { type: 'stone_cottage', x: 10.2, z: -10.2, rot: 3 }, { type: 'cottage', x: -10.4, z: 10, rot: 1 },
    { type: 'chapel', x: 21.5, z: -5, rot: 3, out: true },
    ...[0, 1, 2].flatMap((i) => [0, 1].map((k): Planned => ({ type: 'tree', x: 8.4 + 3 * i, z: 26.6 + 3 * k, rot: 0, out: true }))),
  ],
  [
    ...fort,
    { type: 'oc6094-1', x: -10.4, z: 0.1, rot: 1 }, { type: 'oc6094-2', x: 10.4, z: 1, rot: 3 },
    { type: townHouse('Yellow'), x: -10.4, z: 4.8, rot: 1 }, { type: townHouse('White'), x: -4.7, z: -10.6, rot: 0 },
    { type: 'oc4806b2', x: -7.6, z: 19.6, rot: 0, out: true }, { type: 'oc4806b2', x: 7.6, z: 19.6, rot: 0, out: true },
    { type: townHouse('Red'), x: -21, z: 0, rot: 1, out: true }, { type: townHouse('Blue'), x: 21, z: 2, rot: 3, out: true },
    { type: townHouse('Green'), x: -21, z: -6, rot: 1, out: true }, { type: townHouse('Gray'), x: 21, z: 8, rot: 3, out: true },
  ],
  [
    { type: 'town_fountain', x: 4.4, z: -5.2, rot: 0 }, ...[-1, 1].map((side): Planned => ({ type: 'market_stall', x: 4.4 * side, z: 24, rot: side > 0 ? 3 : 1, out: true })), { type: 'market_stall', x: 4.4, z: 27.4, rot: 3, out: true },
    { type: townHouse('White'), x: -21, z: -12, rot: 1, out: true }, { type: townHouse('Yellow'), x: 21, z: -11, rot: 3, out: true }, { type: townHouse('Red'), x: 4, z: -20.6, rot: 2, out: true },
    { type: 'storehouse', x: -3, z: -21, rot: 2, out: true }, { type: 'scribes_house', x: -10, z: -21, rot: 2, out: true },
    ...[-1, 1].flatMap((side) => [[2.9, 17.4], [2.9, 21.4]].map(([x, z]): Planned => ({ type: 'lantern', x: x * side, z, rot: 0, out: true }))), { type: 'lantern', x: -2.6, z: 9.4, rot: 0 }, { type: 'lantern', x: 2.6, z: 9.4, rot: 0 },
  ],
  [
    // (the back comes first: where a hill is in its way the river is shorter, but it always has its two ends)
    ...[-16.8, -8.4, 0, 8.4, 16.8].map((z): Planned => ({ type: 'river', x: RIVER, z, rot: 0, out: true, fixed: true })),
    { type: 'river_end', x: RIVER, z: -23.45, rot: 0, out: true, fixed: true }, { type: 'river_end', x: RIVER, z: 23.45, rot: 2, out: true, fixed: true },
    ...[11.8, 20.2].map((z): Planned => ({ type: 'quay', x: RIVER - 6.15, z, rot: 0, out: true, fixed: true })),
    { type: 'trade_ship', x: RIVER - 0.9, z: 12.5, rot: 1, out: true, fixed: true }, { type: 'rowboat', x: RIVER + 0.8, z: -8.1, rot: 1, out: true, fixed: true },
    ...[-14, 2.6, 21.8].map((z): Planned => ({ type: 'oc6096b5', x: RIVER + 0.2, z, rot: 1, out: true, fixed: true })),
    { type: 'watermill', x: RIVER - 5.2, z: -7.8, rot: 3, out: true, fixed: true }, { type: 'lighthouse', x: 25.6, z: 28.6, rot: 0, out: true },
    { type: 'harbor_house', x: 27, z: -14, rot: 1, out: true }, { type: 'harbor_house', x: 27, z: -19, rot: 1, out: true }, { type: 'raven_tower', x: -21.5, z: 15.4, rot: 0, out: true },
  ],
];
/** what the later phases need no more, by the phase in which it goes: people live in houses then */
export const GONE: Readonly<Record<number, readonly string[]>> = { 3: ['tent'], 4: ['palisade', 'stake_gate', 'hut'] };
