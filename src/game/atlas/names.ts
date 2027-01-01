// What a place is called, for whoever is there: the words beside its round map, and those that stand on the large one.
import { wildPlace } from '../wilds';
import type { MapName } from '@/lib/mapMarks';
import { ownToWorld } from '@/lib/math';
import { memoEach } from '@/lib/memo';
import { capital } from '@/lib/words';
import { ARENA_ENV_BY_ID, arenaState } from '../arena';
import { buildingsIn } from '../byWorld';
import { sizeFor } from '../data/buildables';
import { CASTLE_AT, CASTLES, RIVAL_WALLS, RIVAL_WALLS_AT, RIVER_BRIDGE, RIVER_BRIDGE_AT, type CastleWorld, type Footing } from '../data/castles';
import { castleFootOf, castleOfGround, PLATFORM, PLATFORM_GROUND } from '../challengeGrounds/plan';
import { CULTIVATED_PLOTS } from '../data/cultivatedPlots';
import { sizeOf, type SetDown } from '../data/dressing';
import { GROUNDS } from '../data/grounds';
import { HIDEOUT_AT, hideoutSpot } from '../data/hideouts';
import { doorLabelOf, INTERIORS, NAMED } from '../data/interiors';
import { TERRAIN_REGIONS } from '../data/terrainRegions';
import { MERCHANT_SPOT } from '../data/trade';
import { POND, VILLAGE_HUT_HALF, VILLAGE_HUTS } from '../data/world';
import { isChallengeGround, TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { YARD } from '../deeps/land';
import { CHAMBERS, HUT, SORTING, TOWER, type Chamber } from '../deeps/plan';
import { SIDE } from '../gardens/maze';
import { BOARD, FOUNTAIN, MAZE, POOL, SQUARE, TERRACE } from '../gardens/plan';
import { isBeneath } from '../ground';
import { hideoutOf } from '../hideouts';
import type { GameState } from '../store/gameStore';
import { HALF as LISTS_HALF } from '../tilt/course';
import { isListsClear, LISTS, LISTS_WORLD } from '../tilt/grounds';
import { isBuilt, type PlacedBuilding, type Villager } from '../types';
import { inWorld, type Area } from './ownPlaces';
import { HOME_REACH } from '../realm/plan';

interface Spot { readonly x: number; readonly z: number }

/** Where the player is: in a room by the name of its building; at home by that of the plot of land or the hill they stand on, if it
 *  is one that has a name. Past the homestead's own ground lies country that is nobody's. */
export function nameHere(st: Pick<GameState, 'destination' | 'interior' | 'buildings' | 'villagers'>, { x, z }: Spot): string {
  const world = st.destination, inside = st.interior !== null && st.buildings.find(({ id }) => id === st.interior);
  if (inside) return capital(doorLabelOf(inside, st.villagers));
  if (world === null) {
    const plot = [...GROUNDS, ...CULTIVATED_PLOTS].find((of) => Math.abs(x - of.x) <= of.halfX && Math.abs(z - of.z) <= of.halfZ);
    const hill = TERRAIN_REGIONS.find((of) => Math.abs(x - of.x) <= of.half && Math.abs(z - of.z) <= of.half);
    if (plot ?? hill) return (plot ?? hill)!.name;
    if (Math.max(Math.abs(x), Math.abs(z)) > HOME_REACH) return 'The Open Country';
  }
  return nameOfAll(world);
}

/** All of the place they are at, which the large map shows. */
export function nameOfAll(world: string | null): string {
  if (world === null) return 'The Homestead';
  return world === 'arena' && arenaState.env ? ARENA_ENV_BY_ID[arenaState.env].name : WORLD_DESTINATION_BY_ID[world].name;
}

// ---- what has a name on the large map ----

const named = (name: string, of: MapName['of'], { x, z }: Spot, half?: MapName['half'], id = name): MapName => ({ id, name, of, x, z, half });

/** where some things are that are set down in a world, and how far they reach from their middle */
function about(at: Footing, things: readonly SetDown[]): [middle: Spot, half: MapName['half']] {
  const all = things.map(({ what, x, z, yaw = 0 }) => {
    const [wide, , deep] = sizeOf(what), turn = at.turn + yaw, [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
    return { ...ownToWorld(at, x, z), across: (cos * wide + sin * deep) / 2, down: (sin * wide + cos * deep) / 2 };
  });
  const [west, north] = [Math.min(...all.map((one) => one.x - one.across)), Math.min(...all.map((one) => one.z - one.down))];
  const [east, south] = [Math.max(...all.map((one) => one.x + one.across)), Math.max(...all.map((one) => one.z + one.down))];
  return [{ x: (west + east) / 2, z: (north + south) / 2 }, [(east - west) / 2, (south - north) / 2]];
}

/** At home: the plots of land and the hills, the pond, and the merchant's three walls */
const AT_HOME: readonly MapName[] = [
  ...[...GROUNDS, ...CULTIVATED_PLOTS].map((plot) => named(plot.name, 'land', plot, [plot.halfX, plot.halfZ])),
  ...TERRAIN_REGIONS.map((hill) => named(hill.name, 'land', hill)),
  named('The pond', 'land', POND, [POND.radius, POND.radius]), named("The merchant's camp", 'place', MERCHANT_SPOT, [8, 6]),
];
/** ...and the huts of the two who lived there before the player did, until they come to live with them */
const NEIGHBORS = (['farmer_alric', 'miller_beda'] as const).map((id, i) => (
  named(id === 'farmer_alric' ? "Alric's Hut" : "Beda's Hut", 'house', VILLAGE_HUTS[i], [VILLAGE_HUT_HALF, VILLAGE_HUT_HALF], id)
));

const castle = (name: string, world: CastleWorld): MapName => (
  named(name, 'castle', ...about(CASTLE_AT[world], CASTLES[world](false).filter(({ what }) => what === 'castleHill')))
);
/** what the realm has built in its worlds */
const BUILT: Readonly<Record<string, readonly MapName[]>> = {
  'template-01': [castle("King Leo's castle", 'template-01')],
  'template-03': [named('The bridge', 'place', ...about(RIVER_BRIDGE_AT, RIVER_BRIDGE.filter(({ what }) => what === 'riverBridge')))],
  'template-05': [
    castle("Cedric's castle", 'template-05'),
    named('The unfinished walls', 'place', ...about(RIVAL_WALLS_AT, RIVAL_WALLS.filter(({ what }) => what.endsWith('Wall')))),
  ],
  'template-06': [castle('The Sister Keep', 'template-06')],
};

/** ...and what stands at Richard's challenge grounds */
const atGround = memoEach((ground: string): readonly MapName[] => {
  const { x, z } = WORLD_DESTINATION_BY_ID[ground].origin, { of } = castleOfGround(ground, false, false);
  return [
    named('The castle', 'castle', ...about(castleFootOf(ground), of.filter(({ what }) => what === 'castleHill'))),
    ...(ground === PLATFORM_GROUND ? [named('The raised platform', 'place', { x: x + PLATFORM.x, z: z + PLATFORM.z }, [PLATFORM.halfX, PLATFORM.halfZ])] : []),
  ];
});

const round = ({ x, z }: Spot, across: number, down = across): Area => ({ x: x - across, z: z - down, w: 2 * across, d: 2 * down });
const chamber = ({ x, z, rx, rz }: Chamber): Area => round({ x, z }, rx, rz);
/** ...and what the game has laid in places of its own, in studs from their middle */
const LAID: Readonly<Record<string, (beneath: boolean) => readonly (readonly [name: string, of: MapName['of'], where: Area])[]>> = {
  'queens-gardens': () => [
    ['The maze', 'place', round(MAZE, SIDE / 2)], ['The chessboard', 'place', round(BOARD, 4 * SQUARE)], ['The fountain', 'place', round(FOUNTAIN, 16)],
    ['The terrace', 'place', TERRACE], ['The pool', 'land', POOL],
  ],
  'jewel-deeps': (beneath) => (beneath ? [
    ['The great hall', 'place', chamber(CHAMBERS.hall)], ['The turntable', 'place', chamber(CHAMBERS.turning)],
    ...(['ruby', 'emerald', 'sapphire', 'diamond'] as const).map((jewel) => [`The ${jewel} chamber`, 'place', chamber(CHAMBERS[jewel])] as const),
    ['The lake', 'land', chamber(CHAMBERS.lake)],
  ] : [
    ['The mouth of the mine', 'place', round({ x: CHAMBERS.turning.x, z: YARD.z }, 6, 2)], ['The winding tower', 'place', round(TOWER, TOWER.wide / 2)],
    ["The foreman's hut", 'house', round(HUT, HUT.w / 2, HUT.d / 2)], ['The sorting table', 'house', round(SORTING, 12, 5)], ['The quarry', 'land', YARD],
  ]),
};

/** Of the houses one can go into only those have a name that is worth reading: the keep is on a pin, a wall has a tower at each of its
 *  corners, and a hut is one of many until somebody lives in it. */
const isWorthNaming = ({ type, owner }: PlacedBuilding, villagers: readonly Villager[]): boolean => (
  !!INTERIORS[type] && type !== 'keep' && type !== 'tower' && (!NAMED[type] || villagers.some(({ id }) => id === owner))
);

/** All that has a name on the large map of the place the player is at and no pin there, for one sees what it is: castles, stretches of
 *  land, houses. (What is on a pin says itself what it is called: marks.ts.) */
export function namesIn(st: Pick<GameState, 'destination' | 'buildings' | 'villagers' | 'hideouts'>): MapName[] {
  const world = st.destination, beneath = isBeneath(), arrival = world !== null && !beneath && TEMPLATE_ARRIVAL_SPAWN[world], camp = world !== null && HIDEOUT_AT[world];
  const houses = buildingsIn(st.buildings, world).filter((b) => isWorthNaming(b, st.villagers) && isBuilt(b)).map((b) => {
    const [wide, deep] = sizeFor(b.type, b.rot);
    return named(capital(doorLabelOf(b, st.villagers)), 'house', b, [wide / 2, deep / 2], b.id);
  });
  if (world === null) return [...AT_HOME, ...NEIGHBORS.filter(({ id }) => !st.villagers.some((v) => v.id === id)), ...houses];
  const { origin } = WORLD_DESTINATION_BY_ID[world];
  return [
    ...(isChallengeGround(world) ? atGround(world) : BUILT[world] ?? []), ...(world === LISTS_WORLD && isListsClear(st.buildings) ? [named('The lists', 'place', LISTS, [2, LISTS_HALF])] : []),
    ...(LAID[world]?.(beneath) ?? []).map(([name, of, where]) => { const { halfX, halfZ, ...at } = inWorld(where, origin); return named(name, of, at, [halfX, halfZ]); }),
    ...(wildPlace(world)?.names ?? []).map(({ name, of, x, z, halfX, halfZ }) => named(name, of, { x: origin.x + x, z: origin.z + z }, [halfX, halfZ])),
    // (only a camp that the player has found: what they have not is on no map)
    ...(camp && hideoutOf(st.hideouts, world)?.scouted ? [named(capital(`${camp.band}' camp`), 'place', hideoutSpot(camp), [12, 12])] : []),
    ...(arrival ? [named('The road out', 'place', arrival, [1, 1])] : []), ...houses,
  ];
}
