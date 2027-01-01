// How a settlement grows: the phases it goes through, from a camp to a city; what each of them takes and gives; and what is built for
// each, and where. (What it does with that is game/growing.ts's: this is a list.)
//
// A settlement keeps how far it has come as `growthTier` (types/world.ts), the place of its phase in this list: 0 as it is founded.
import type { ItemId, Settlement } from '../types';
import { SETTLEMENT_FOUNDING } from './settlements';
import { townHouse } from './townBuilds';

/** what one has to have found out elsewhere first: how to build such a thing */
export type Drawing = 'fort' | 'harbor' | 'castle';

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
  /** behind what stands round it its guards stand so many times as much, when they fight without the player */
  walls: number;
}

/** As far as they are built. (The first errand after the founding brings a settlement to the second by itself: data/settlements.ts.) */
export const PHASES: readonly Phase[] = [
  { name: 'a camp', brings: '', needs: { folk: 0, goods: {} }, folk: 6, guards: 4, makes: 0, holds: 2, walls: 1 },
  { name: 'a farmstead', brings: 'huts, a field, a well and a paddock', needs: { folk: 0, goods: {} }, folk: 6, guards: 4, makes: 0, holds: 2, walls: 1 },
  { name: 'a hamlet', brings: 'cottages, a windmill, a stable and a pond, and a wall of stakes round it all', needs: { folk: 6, goods: { plank: 40, stone: 20 } }, folk: 8, guards: 5, makes: 2, holds: 2, walls: 1.1 },
  { name: 'a village', brings: 'a tavern, a smithy, a market stall, an infirmary and a chapel, and more cottages', needs: { folk: 8, goods: { plank: 60, stone: 60 }, building: 3 }, folk: 10, guards: 6, makes: 4, holds: 3, walls: 1.1 },
  { name: 'a fort', brings: 'walls of stone with the Lion Gate in them, a weapons tower, a jail and two crossbow stations, and the first houses before the walls', needs: { folk: 10, goods: { plank: 40, stone: 160, iron_bar: 10 }, drawing: 'fort' }, folk: 12, guards: 7, makes: 6, holds: 3, walls: 1.25 },
  { name: 'a market town', brings: "a fountain, three more market stalls, a storehouse, a scribe's house, lanterns and more houses", needs: { folk: 12, goods: { plank: 120, stone: 120 }, building: 5 }, folk: 14, guards: 8, makes: 8, holds: 3, walls: 1.25 },
  { name: 'a river port', brings: "a river with a quay, a trader's ship and three bridges, a water mill, a lighthouse, a ravens' tower and the houses of the harbor", needs: { folk: 14, goods: { plank: 160, stone: 80, iron_bar: 20 }, drawing: 'harbor' }, folk: 16, guards: 9, makes: 10, holds: 4, walls: 1.25 },
  { name: 'a walled city', brings: 'high walls with spired turrets on every side but that of the river, a moat, two cannons and more houses', needs: { folk: 16, goods: { plank: 80, stone: 320, iron_bar: 40 }, building: 7 }, folk: 18, guards: 10, makes: 12, holds: 4, walls: 1.5 },
  { name: 'a castle town', brings: 'a castle on a hill of its own, with a jewel tower, a jail tower and a yard for tournaments', needs: { folk: 18, goods: { plank: 120, stone: 400, iron_bar: 60 }, drawing: 'castle' }, folk: 21, guards: 11, makes: 14, holds: 5, walls: 1.7 },
  { name: 'a city', brings: 'a great church, an aqueduct with a waterfall at its end, houses with three floors, a stone thrower and a small castle before the back gate', needs: { folk: 21, goods: { plank: 240, stone: 480, iron_bar: 80 }, building: 9 }, folk: 24, guards: 12, makes: 16, holds: 5, walls: 1.8 },
];

/** what each settlement makes of its own, once it makes anything */
export const GOODS: Readonly<Record<string, ItemId>> = { 'template-08': 'wheat', 'template-07': 'iron_ore', 'template-04': 'plank' };

/** The places that grow: those that somebody founded. (The Rival Castle, taken in the war, stays what it is.) */
export const grows = (world: string): boolean => world in SETTLEMENT_FOUNDING;
/** what holds for a settlement now; for one that does not grow, what holds for a camp */
export const phaseOf = (world: string, tier = 0): Phase => PHASES[grows(world) ? Math.min(tier, PHASES.length - 1) : 0];

/** From the castle town on there is a tournament every seventh day, and the place pays twice as much then. */
const CASTLE_TOWN = 8, EVERY = 7;
export const tourneyOn = (world: string, s: Pick<Settlement, 'growthTier'>, day: number): boolean => grows(world) && (s.growthTier ?? 0) >= CASTLE_TOWN && day % EVERY === 0;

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
  /** it stands on the hill of the castle, so high over its foot (metres) */
  up?: number;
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

const upToSeven = [0, 1, 2, 3, 4, 5, 6];
/** how far to the right the middle of the river is: out past the houses on that side */
const RIVER = 33;
/** the phase in which it comes, and the line on that side that whatever is built before it does not go over */
export const AFLOAT = 6, QUAYSIDE = 25;
/** ...and the lines on the other sides, where the walls of a city will be one day */
export const CITY = { left: -25.6, back: -25.4, front: 31.2 };
/** ...and along the wall on the left, as far to the front as this, where its aqueduct will be */
export const WATERWAY = { left: -22.15, front: -2 };

/** The walls of a city: round all of it but where the river is. Lengths of 8 m, plain and with windows by turns, between turrets; the Lion
 *  Gate once more in front, and a smaller gate at the back. */
const RING = { left: -27, back: -27, front: 33, right: 26.4 };
const along = (z: number, rot: 0 | 2): Planned[] => [-21, -9, 9, 21].map((x, i): Planned => ({ type: i % 3 ? 'mc006' : 'mc008', x, z, rot, out: true, ...stone }));
const turret = (x: number, z: number): Planned => ({ type: 'mc003', x, z, rot: 0, out: true, ...stone, joins: true });
const city: Planned[] = [
  ...along(RING.front, 0), ...along(RING.back, 2), ...[-21, -13, -1, 7, 19, 27].map((z, i): Planned => ({ type: i % 2 ? 'mc006' : 'mc008', x: RING.left, z, rot: 3, out: true, ...stone })),
  ...[-15, 15].flatMap((x) => [turret(x, RING.front), turret(x, RING.back)]), ...[-4, 4].map((x) => turret(x, RING.back)), turret(RING.left, -7), turret(RING.left, 13),
  ...[RING.front, RING.back].flatMap((z) => [turret(RING.left, z), turret(RING.right, z)]),
  { type: 'lion_gate', x: 0, z: RING.front, rot: 0, out: true, fixed: true }, { type: 'gate', x: 0, z: RING.back, rot: 2, out: true, fixed: true },
  // before them a moat, as far as the ground is level, with a bridge to the gate
  ...[-16.8, -8.4, 0, 8.4, 16.8].map((x): Planned => ({ type: 'moat', x, z: RING.front + 6, rot: 1, out: true, fixed: true })),
  ...upToSeven.map((i): Planned => ({ type: 'moat', x: RING.left - 5.5, z: -21 + 8.4 * i, rot: 0, out: true, fixed: true })),
  { type: 'town_bridge', x: 0, z: RING.front + 8, rot: 0, out: true, fixed: true },
];

/** A castle as the original builds it: a hill behind a drawbridge, the keep on top of it and a tower on each of its corners; and beside it a
 *  jewel tower and a jail, and a yard for tournaments before it. `at`: where the middle of the hill is; `side`: by how many quarters its
 *  front is turned. */
const HILL = 2.56;
const castle = (at: { x: number; z: number }, side: 0 | 1 | 2 | 3): Planned[] => {
  const put = (type: string, x: number, z: number, rot: 0 | 1 | 2 | 3, more: Partial<Planned> = {}): Planned => {
    const spot = side === 0 ? { x, z } : side === 1 ? { x: z, z: -x } : side === 2 ? { x: -x, z: -z } : { x: -z, z: x };
    return { type, x: at.x + spot.x, z: at.z + spot.z, rot: ((rot + side) % 4) as 0 | 1 | 2 | 3, out: true, fixed: true, ...more };
  };
  return [
    put(CASTLE_HILL, 0, 0, 0, { sunk: true }),
    put('oc6098b2', 0.3, 0.47, 0, { up: HILL }), put('oc6098-3', -6.4, -3.65, 0, { up: HILL }), put('oc6098-4', 6.4, -3.28, 0, { up: HILL }), put('oc6098-5', -6.4, 2.96, 0, { up: HILL }), put('oc6098-6', 6.4, 2.72, 0, { up: HILL }),
    put('oc6098b3', -11.6, -3, 0), put('oc6094b5', 12.4, -3, 0), put('oc6095-1', 12.4, 4.4, 0), put('oc6096-4', -11.6, 3.6, 0),
    // the yard
    put('gen_oc6095b4', -6.4, 10.4, 0), put('gen_oc6095b5', 6.4, 12.4, 0), put('quintain', 0, 14.6, 0), ...[-11.4, 11.4].map((x) => put('banner', x, 9.4, 0)),
  ];
};
/** the base that it stands on */
export const CASTLE_HILL = 'oc6098-1';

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
    ...[0, 1, 2].flatMap((i) => [0, 1].map((k): Planned => ({ type: 'farmplot', x: 10.7 + 2 * i, z: 26.4 + 2 * k, rot: 0, out: true }))),
    { type: 'paddock', x: 14, z: 21.8, rot: 0, out: true },
  ],
  [
    ...wall,
    { type: 'cottage', x: 5, z: -10.6, rot: 0 }, { type: 'stone_cottage', x: 10.4, z: -4, rot: 3 }, { type: 'cottage', x: -10.4, z: -4, rot: 1 },
    { type: 'long_table', x: -6, z: 7.4, rot: 0 }, { type: 'stable', x: 22, z: 21.6, rot: 0, out: true },
    { type: 'windmill', x: -20.6, z: 9, rot: 0, out: true }, { type: 'swan_pond', x: 21, z: 13.9, rot: 0, out: true },
  ],
  [
    { type: 'tavern', x: 10.2, z: 6.2, rot: 3 }, { type: 'forge', x: 5.4, z: 10.4, rot: 2 }, { type: 'market_stall', x: -6.4, z: -3.4, rot: 1 },
    { type: 'infirmary', x: 0, z: -9.6, rot: 0 }, { type: 'cottage', x: -10.2, z: -10.2, rot: 0 }, { type: 'stone_cottage', x: 10.2, z: -10.2, rot: 3 }, { type: 'cottage', x: -10.4, z: 10, rot: 1 },
    { type: 'chapel', x: 21.5, z: -5, rot: 3, out: true },
    ...[-23.6, 17].flatMap((x) => [26.8, 29.6].map((z): Planned => ({ type: 'tree', x, z, rot: 0, out: true }))),
  ],
  [
    ...fort,
    { type: 'oc6094-1', x: -10.4, z: 0.1, rot: 1 }, { type: 'oc6094-2', x: 10.4, z: 1, rot: 3 },
    { type: townHouse('Yellow'), x: -10.4, z: 4.8, rot: 1 }, { type: townHouse('White'), x: -4.7, z: -10.6, rot: 0 },
    { type: 'oc4806b2', x: -7.6, z: 19.6, rot: 0, out: true }, { type: 'oc4806b2', x: 7.6, z: 19.6, rot: 0, out: true },
    { type: townHouse('Red'), x: -20.7, z: 0, rot: 1, out: true }, { type: townHouse('Blue'), x: 21, z: 2, rot: 3, out: true },
    { type: townHouse('Green'), x: -20.7, z: -6, rot: 1, out: true }, { type: townHouse('Gray'), x: 21, z: 8, rot: 3, out: true },
  ],
  [
    { type: 'town_fountain', x: 4.4, z: -5.2, rot: 0 }, ...[-1, 1].map((side): Planned => ({ type: 'market_stall', x: 4.4 * side, z: 24, rot: side > 0 ? 3 : 1, out: true })), { type: 'market_stall', x: 4.4, z: 27.4, rot: 3, out: true },
    { type: townHouse('White'), x: -20.7, z: -12, rot: 1, out: true }, { type: townHouse('Yellow'), x: 21, z: -11, rot: 3, out: true }, { type: townHouse('Red'), x: 4, z: -20.6, rot: 2, out: true },
    { type: 'storehouse', x: -3, z: -21, rot: 2, out: true }, { type: 'scribes_house', x: -10, z: -21, rot: 2, out: true },
    ...[-1, 1].flatMap((side) => [[2.9, 17.4], [2.9, 21.4]].map(([x, z]): Planned => ({ type: 'lantern', x: x * side, z, rot: 0, out: true }))), { type: 'lantern', x: -2.6, z: 9.4, rot: 0 }, { type: 'lantern', x: 2.6, z: 9.4, rot: 0 },
  ],
  [
    // (the back comes first: where a hill is in its way the river is shorter, but it always has its two ends)
    ...[-16.8, -8.4, 0, 8.4, 16.8].map((z): Planned => ({ type: 'river', x: RIVER, z, rot: 0, out: true, fixed: true })),
    { type: 'river_end', x: RIVER, z: -23.45, rot: 0, out: true, fixed: true }, { type: 'river_end', x: RIVER, z: 23.45, rot: 2, out: true, fixed: true },
    ...[11.8, 20.2].map((z): Planned => ({ type: 'quay', x: RIVER - 6.15, z, rot: 0, out: true, fixed: true })),
    { type: 'trade_ship', x: RIVER - 0.9, z: 12.5, rot: 1, out: true, fixed: true }, { type: 'rowboat', x: RIVER + 0.8, z: -8.1, rot: 1, out: true, fixed: true },
    ...[-14, 2.6, 21.8].map((z): Planned => ({ type: 'town_bridge', x: RIVER + 1.86, z, rot: 1, out: true, fixed: true })),
    { type: 'watermill', x: RIVER - 5.2, z: -7.8, rot: 3, out: true, fixed: true }, { type: 'lighthouse', x: 25.6, z: 28.6, rot: 0, out: true },
    { type: 'harbor_house', x: 27, z: -12.4, rot: 1, out: true }, { type: 'harbor_house', x: 27, z: -17, rot: 1, out: true }, { type: 'raven_tower', x: -21.5, z: 15.4, rot: 0, out: true },
  ],
  [
    ...city, ...[-8, 8].map((x): Planned => ({ type: 'cannon', x, z: 28.6, rot: 0, out: true })),
    { type: townHouse('Blue'), x: 10.4, z: -21, rot: 2, out: true }, { type: townHouse('Green'), x: 16, z: -21, rot: 2, out: true }, { type: townHouse('Gray'), x: -16.4, z: -21, rot: 2, out: true }, { type: townHouse('White'), x: -14, z: 27.4, rot: 2, out: true },
  ],
  [],
  [
    ...[-20.3, -11.2].map((z): Planned => ({ type: 'aqueduct', x: -23.58, z, rot: 0, out: true, fixed: true })), { type: 'waterfall', x: -23.58, z: -4.55, rot: 0, out: true, fixed: true },
    { type: 'great_church', x: -16.2, z: 22, rot: 1, out: true },
    // (where the cottages were)
    { type: townHouse('Brick'), x: -10.2, z: -10.2, rot: 0 }, { type: townHouse('Ochre'), x: 10.2, z: -10.2, rot: 3 }, { type: townHouse('Marble'), x: -10.4, z: 10, rot: 1 },
    { type: townHouse('Ochre'), x: 5, z: -10.6, rot: 0 }, { type: townHouse('Brick'), x: 10.4, z: -4, rot: 3 }, { type: townHouse('Marble'), x: -10.4, z: -4, rot: 1 },
    { type: townHouse('Marble'), x: 21.5, z: -20, rot: 3, out: true }, { type: townHouse('Ochre'), x: -20.6, z: -21, rot: 1, out: true },
    { type: townHouse('Brick'), x: -20.2, z: 27.6, rot: 2, out: true }, { type: 'harbor_house', x: 27, z: -21.6, rot: 1, out: true },
  ],
];
/** What only one of the places builds, and what one is told of it. A castle stands where there is room for it there; the Old Ruins become
 *  a city of gardens, among which the ruins are kept; the Frozen Pass a stronghold with a mine and watch towers all round; and the Siege Camp
 *  a city of engines, with a second wall behind the first. */
interface Own { brings?: string; plan: readonly Planned[] }
const yonder = (type: string, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0): Planned => ({ type, x, z, rot, out: true, fixed: true });
const OWN: Readonly<Record<string, Readonly<Record<number, Own>>>> = {
  'template-08': {
    4: { brings: 'an orchard', plan: [[19, 26.4], [22, 26.4], [19, 29.4], [22, 29.4]].map(([x, z]) => ({ type: 'tree', x, z, rot: 0, out: true })) },
    5: { brings: 'a garden behind the town, where the old ruins are kept', plan: [
      yonder('garden_arch', -16.5, -31.8, 1), ...[-20.4, -12.6].flatMap((x) => [-34.6, -37.4].map((z) => yonder('flowerbed', x, z))), ...[-21.6, -11.4].flatMap((x) => [-41.4, -45].map((z) => yonder('tree', x, z))),
      yonder('mc010', -16.5, -50), yonder('mc009', -24.4, -38.5, 3),
    ] },
    7: { brings: 'a second pond for swans', plan: [yonder('swan_pond', -16.5, -43.6)] },
    8: { plan: castle({ x: 5, z: -50 }, 0) },
    9: { brings: 'a fountain in the garden', plan: [yonder('town_fountain', -16.5, -36.8), yonder('oc6098b1', 26, -36, 2), yonder('oc6096-3', 24, -31, 2)] },
  },
  'template-07': {
    4: { brings: 'a mine', plan: [{ type: 'mine', x: 20.6, z: 27.6, rot: 2, out: true }] },
    7: { brings: 'two watch towers before the gate', plan: [-12, 12].map((x) => yonder('tower', x, 47)) },
    8: { plan: castle({ x: -52, z: -20 }, 1) },
    9: { brings: 'four more watch towers', plan: [yonder('tower', -40, 12), yonder('tower', -40, 30), yonder('tower', -26, 47), yonder('tower', 26, 47), yonder('oc6098b1', 18, -35, 2), yonder('oc6096-3', 8, -34, 2)] },
  },
  'template-04': {
    4: { brings: 'a yard where engines are built', plan: [{ type: 'engine_yard', x: 20.6, z: 27.6, rot: 2, out: true }] },
    5: { brings: 'two catapults behind the town', plan: [yonder('oc6096-4', -12, -34.4, 2), yonder('oc6032b2', 9, -34.4, 2)] },
    7: { brings: 'a second wall behind the first', plan: [
      ...[-16, -8, 8, 16].map((x): Planned => ({ ...yonder('mc005', x < 0 ? x + 2 : x - 2, -42, 2), sunk: true })), yonder('gate', 0, -42, 2), ...[-20, 20].map((x): Planned => ({ ...yonder('mc004', x, -42), sunk: true, joins: true })),
    ] },
    8: { plan: castle({ x: 56, z: -8 }, 3) },
    9: { brings: 'a siege tower, more engines and a second yard for them', plan: [yonder('oc6096b3', 16, -35.4), yonder('oc6096-3', -5, -34.4, 2), yonder('engine_yard', -18, -35), yonder('oc6098b1', 30, -36, 2)] },
  },
};
/** what one is told that only this place gets with a phase */
export const besidesOf = (world: string, tier: number): string | undefined => OWN[world]?.[tier]?.brings;
/** what stands on the hill of a castle */
export const ON_THE_HILL: ReadonlySet<string> = new Set(castle({ x: 0, z: 0 }, 0).filter(({ up }) => up).map(({ type }) => type));
/** all that is built in a place for a phase */
export const planFor = (world: string, tier: number): readonly Planned[] => [...PLANS[tier], ...(OWN[world]?.[tier]?.plan ?? [])];
/** what the later phases need no more, by the phase in which it goes: people live in houses then */
export const GONE: Readonly<Record<number, readonly string[]>> = { 3: ['tent'], 4: ['palisade', 'stake_gate', 'hut'], 9: ['cottage', 'stone_cottage'] };
