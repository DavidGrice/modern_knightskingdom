// How a settlement grows: the phases it goes through, from a camp to a city; what each of them takes and gives; and what is built for
// each, and where. (What it does with that is game/growing.ts's: this is a list.)
//
// A settlement keeps how far it has come as `growthTier` (types/world.ts), the place of its phase in this list: 0 as it is founded.
import type { ItemId, Settlement } from '../types';
import { SETTLEMENT_FOUNDING } from './settlements';

export interface Phase {
  /** what such a place is called, with its article */
  name: string;
  /** what one is told who asks what would come of it */
  brings: string;
  /** what it takes to get there from the one before: so many people who live there, goods, and a level in building */
  needs: { folk: number; goods: Partial<Record<ItemId, number>>; building?: number };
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
}

/** how far out the wall of stakes is, and how many lengths of it are on a side, 4 m each: the last ones cross at the corners */
export const WALL = 13;
const LENGTHS = [-12, -8, -4, 0, 4, 8, 12];
const wall: Planned[] = [
  ...LENGTHS.flatMap((a): Planned[] => [{ type: 'palisade', x: a, z: -WALL, rot: 0, fixed: true }, { type: 'palisade', x: -WALL, z: a, rot: 1, fixed: true }, { type: 'palisade', x: WALL, z: a, rot: 1, fixed: true }]),
  // (in front the middle one is the way in)
  ...LENGTHS.map((a): Planned => ({ type: a ? 'palisade' : 'stake_gate', x: a, z: WALL, rot: 0, fixed: true })),
];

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
    ...[0, 1, 2].flatMap((i) => [0, 1].map((k): Planned => ({ type: 'farmplot', x: -11 + 2 * i, z: 17.5 + 2 * k, rot: 0, out: true }))),
    { type: 'paddock', x: 9, z: 19.5, rot: 0, out: true },
  ],
  [
    ...wall,
    { type: 'cottage', x: 5, z: -10.6, rot: 0 }, { type: 'stone_cottage', x: 10.4, z: -4, rot: 3 }, { type: 'cottage', x: -10.4, z: -4, rot: 1 },
    { type: 'long_table', x: -6, z: 7.4, rot: 0 }, { type: 'stable', x: 17.5, z: 18.5, rot: 0, out: true },
    { type: 'windmill', x: -21, z: 9, rot: 0, out: true }, { type: 'swan_pond', x: -21, z: 19, rot: 0, out: true },
  ],
  [
    { type: 'tavern', x: 10.2, z: 6.2, rot: 3 }, { type: 'forge', x: 5.4, z: 10.4, rot: 2 }, { type: 'market_stall', x: -6.4, z: -3.4, rot: 1 },
    { type: 'infirmary', x: 0, z: -10.2, rot: 0 }, { type: 'cottage', x: -10.2, z: -10.2, rot: 0 }, { type: 'stone_cottage', x: 10.2, z: -10.2, rot: 3 }, { type: 'cottage', x: -10.4, z: 10, rot: 1 },
    { type: 'chapel', x: 19, z: -4, rot: 3, out: true },
    ...[0, 1, 2].flatMap((i) => [0, 1].map((k): Planned => ({ type: 'tree', x: 4 + 3 * i, z: 25.5 + 3 * k, rot: 0, out: true }))),
  ],
];
/** what the later phases need no more, by the phase in which it goes: people live in houses then */
export const GONE: Readonly<Record<number, readonly string[]>> = { 3: ['tent'] };
