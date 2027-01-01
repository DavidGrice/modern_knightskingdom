// The map of the place the player is at: its land, with all that grows and is built there now. One land for whoever draws it, the
// small map and the large one alike (components/hud/map/), and the same object for as long as nothing on it has changed.
//
// The ground of a place comes from ground.ts, once it is laid, and from the data of the place; what the player and the realm put on
// it from the store. Who and what moves about is on no land: those are the marks of the map (marks.ts).
import { boxOfPoints, boxRound, wider, type Box, type Land, type Tree } from '@/lib/land';
import { memoEach, memoLast } from '@/lib/memo';
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { arenaState } from '../arena';
import { buildingsIn, byWorld } from '../byWorld';
import { ROADS } from '../data/bakes';
import { INTERIORS, pocketFor } from '../data/interiors';
import { fileOf } from '../data/modelSizes';
import { WORLD_HALF } from '../data/world';
import { ARENA_ORIGIN, ARENA_RADIUS, isChallengeGround, isOpenWorld, isOwnPlace, resolveDestPoint, WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { dungeonState } from '../dungeon';
import { getMountedRegion, groundVersion, isBeneath, surveyVisited } from '../ground';
import { isHidden } from '../hideouts';
import { playerState } from '../playerState';
import { ROAD_HALF } from '../realm/country';
import type { Line } from '../realm/lines';
import { HOME_REACH } from '../realm/plan';
import { trailOf } from '../realm/trails';
import { sceneryIn, type Setting } from '../scenery';
import { sitesIn, type SocketSite } from '../sites/sites';
import type { MapReach } from '../store/appStore';
import type { GameState } from '../store/gameStore';
import type { ClaimedPlot, PlacedBuilding, ResourceNodeState } from '../types';
import { challengeLand } from './challengeGrounds';
import { boxAt, cellAt, COUNTRY_WAYS, countryAt, type CountryMap } from './country';
import { homeLand } from './home';
import { kindsOf, plainOf, reliefOf } from './landscape';
import { ownLand } from './ownPlaces';
import { branchesOf, emptyMap, whatIsBuilt, whatIsSetOut } from './pieces';
import { laidPlates, waysOf, type Plate } from './roads';
import { arenaLand, cryptLand, roomLand } from './rooms';

/** what of the game's state is on a map */
type Known = Pick<GameState, 'destination' | 'interior' | 'buildings' | 'keep' | 'sites' | 'nodes' | 'waterworks' | 'landTier' | 'hideouts' | 'claimedWorlds'>;

const NOWHERE: Land = { beyond: 'none', patches: [], trees: [], ways: [], built: [] };

// ---- the ground of a world ----

const woods = new Map<string, readonly Tree[]>();
/** The trees of a landscape have come down to its ground (woods.ts): there they are, told from the middle of the world. */
export function layWoods(world: string, trees: readonly Tree[]): void { woods.set(world, trees); }

/** a plate of a world's road, as large as beside a minifigure (metres) */
const PLATE_LONG = 256 * UNIT;
function groundOf(world: string, _version: number, trees: readonly Tree[], beneath: boolean, plot?: ClaimedPlot, trail?: Line): Land {
  if (isChallengeGround(world)) return challengeLand(world, plot);
  if (isOwnPlace(world)) return ownLand(world, beneath) ?? NOWHERE;
  const survey = surveyVisited(), dest = WORLD_DESTINATION_BY_ID[world], { origin } = dest;
  if (!survey) return NOWHERE;
  const beyond = plainOf(survey);
  return {
    beyond, grid: kindsOf(survey, beyond), relief: reliefOf(survey), patches: [], built: [],
    trees: trees.map(({ x, z, r }) => ({ x: origin.x + x, z: origin.z + z, r })),
    ways: [...waysOf(laidPlates(ROADS[world]?.laid ?? [], PLATE_LONG, (x, z) => resolveDestPoint(dest, x, z))), ...COUNTRY_WAYS, ...(trail ? [{ line: trail, half: ROAD_HALF }] : [])],
  };
}
const NO_TREES: readonly Tree[] = [];
/** Home, and the open country round it, which is one land with it. Of how high it is each has a map of its own: there is one at a time,
 *  that of home for whoever is there. */
const openLand = memoLast((home: Land, { grid, relief, trees }: CountryMap, isAway: boolean): Land => (
  { ...home, grid, relief: isAway ? relief : home.relief, trees: [...home.trees, ...trees], ways: [...home.ways, ...COUNTRY_WAYS] }
));

// ---- what stands on it ----

const nodesIn = byWorld<ResourceNodeState>();
/** (as large as they are drawn: components/world/ResourceNodes.tsx) */
const treesAmong = memoLast((nodes: readonly ResourceNodeState[]): Tree[] => (
  nodes.filter(({ kind, respawnAt }) => kind === 'tree' && respawnAt === null).map(({ x, z, scale, model }) => ({ x, z, r: branchesOf(fileOf(model!), WORLD_SCALE * scale) }))
));
/** (the plates are the same ones as long as nobody lays or lifts one) */
const waysAlong = memoLast((...plates: Plate[]) => waysOf(plates));
const sitesOf = memoLast((keep: Known['keep'], sites: readonly SocketSite[], world: string | null) => sitesIn({ keep, sites: [...sites] }, world));

function withAll(
  ground: Land, pieces: readonly PlacedBuilding[], sites: readonly SocketSite[], settings: readonly Setting[], nodes: readonly ResourceNodeState[], hidden: boolean,
): Land {
  const on = emptyMap();
  whatIsSetOut(on, hidden ? settings.filter(({ hides }) => !hides) : settings);
  whatIsBuilt(on, pieces, hidden ? sites.filter(({ layout }) => layout !== 'stronghold') : sites);
  return {
    ...ground, patches: [...ground.patches, ...on.patches], trees: [...ground.trees, ...treesAmong(nodes), ...on.trees],
    ways: [...ground.ways, ...waysAlong(...on.plates)], built: [...ground.built, ...on.built],
  };
}

/** One goes in and out of a mine: so the ground beneath and that over it are kept apart, and each with all that is there. */
const floorOf = memoEach((_beneath: boolean) => ({ groundOf: memoLast(groundOf), withAll: memoLast(withAll) }));

/** The map of a place, and how far one sees on the round one of it, from its middle to every side (metres). That is where one is
 *  oneself, or else `middle`: a room and the arena are shown whole, and one walks about on them. */
export interface PlaceMap { readonly land: Land; readonly reach: number; readonly middle?: { readonly x: number; readonly z: number }; /** all there is of it, where that is not told by the land */ readonly whole?: Box }

/** how far that is where there is more to see than so much, whichever of the two the player has it at */
const REACH: Record<'home' | 'open' | 'ground' | 'own' | 'crypt', Record<MapReach, number>> = {
  home: { near: 80, far: WORLD_HALF }, open: { near: 80, far: 160 }, ground: { near: 120, far: 220 }, own: { near: 56, far: 112 }, crypt: { near: 36, far: 72 },
};
/** past the walls of the arena, and past the corners of a room (metres) */
const ROUND = { arena: 8, room: 1 } as const;

/** Where the player is now, as a map has it, for whoever is `at` a spot there. While the ground of a place is not laid yet there is
 *  nothing on it. */
export function mapHere(st: Known, reach: MapReach = 'near', at: { readonly x: number; readonly z: number } = playerState): PlaceMap {
  const inside = st.interior === null ? undefined : st.buildings.find(({ id }) => id === st.interior), world = st.destination;
  if (inside && INTERIORS[inside.type]) {
    const { halfX, halfZ } = INTERIORS[inside.type];
    return { land: roomLand(inside), reach: Math.hypot(halfX, halfZ) + ROUND.room, middle: pocketFor(inside.type, inside.id) };
  }
  if (world === 'dungeon') return { land: cryptLand(dungeonState.layout), reach: REACH.crypt[reach] };
  if (world === 'arena') return { land: arenaLand(arenaState.env ?? 'earth'), reach: ARENA_RADIUS + ROUND.arena, middle: ARENA_ORIGIN };
  const isThere = world === null || getMountedRegion() === world, beneath = isBeneath(), floor = floorOf(beneath);
  const { x, z } = at, cell = cellAt(x, z), isAway = world === null && Math.max(Math.abs(x), Math.abs(z)) > HOME_REACH;
  const ground = !isThere ? NOWHERE : world === null ? openLand(homeLand(groundVersion(), st.landTier, st.waterworks), countryAt(...cell, groundVersion()), isAway)
    : floor.groundOf(world, groundVersion(), woods.get(world) ?? NO_TREES, beneath, st.claimedWorlds[world], trailOf(world));
  return {
    land: !isThere ? ground : floor.withAll(
      ground, buildingsIn(st.buildings, world), sitesOf(st.keep, st.sites, world), sceneryIn(world), nodesIn(st.nodes, world), isHidden(st.hideouts, world),
    ),
    ...(isAway && { whole: boxAt(cell) }),
    reach: REACH[world === null ? 'home' : isOwnPlace(world) ? 'own' : isOpenWorld(world) ? 'open' : 'ground'][reach],
  };
}

/** what is shown of a place whose ground is not laid yet, and how much there is to be round the rooms of the Crypt (metres) */
const NOT_YET = 100, ROUND_ROOMS = 8;
/** All of a place, from one edge of it to the other: so much of it the large map can show. */
export function wholeOf({ land, reach, middle, whole }: PlaceMap, world: string | null): Box {
  if (whole) return whole;
  if (world === null) return boxRound(0, 0, WORLD_HALF); // (its `relief` is no more than the hills)
  if (middle) return boxRound(middle.x, middle.z, reach);
  const on = land.relief ?? land.grid, corners = land.patches.flatMap((patch) => patch.corners);
  if (on) return { minX: on.x0, maxX: on.x0 + (on.cols - 1) * on.step, minZ: on.z0, maxZ: on.z0 + (on.rows - 1) * on.step };
  if (corners.length) return wider(boxOfPoints(corners), ROUND_ROOMS);
  const { x, z } = WORLD_DESTINATION_BY_ID[world].origin;
  return boxRound(x, z, NOT_YET);
}
