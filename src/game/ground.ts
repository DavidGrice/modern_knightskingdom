'use client';
// The ground everyone in the world stands on, and the one place that says how high it is.
//
// The homestead is flat, at 0, but for its raised land (components/world/TerrainRegions.tsx). Round it lies the open country,
// which is worked out (realm/country.ts), and in that the places of the realm, each in a square of its own (realm/plan.ts) and
// with a land of its own: all of these are laid at the same time, and whoever goes from one to the next goes from one ground onto
// the other. The places behind a door (the Crypt's floors, the arena's sand, a challenge ground) bring theirs when the player
// comes in. A place may bring two pieces, one over the other, as a hill with a mine under it does. Whoever draws a piece lays it
// here once it stands, as the group that holds the ground AND NOTHING ELSE: anything else in that group lifts whoever walks into
// it onto its top.
//
// A leaf: three, data tables and the index. The store reads it (slices/buildSlice.ts), so nothing here may lead back to
// the store. These functions lived in TemplateWorld.tsx once, whose imports do, and the game crashed on its first page
// ("Cannot access 'useGameStore' before initialization").
import * as THREE from 'three';
import { BATTLE_DOME, STORM_WORLD } from './data/world';
import { isChallengeGround, isOwnPlace, TEMPLATE_ARRIVAL_SPAWN } from './data/worlds';
import { indexGround, overlaid, type GroundIndex, type Survey } from './groundIndex';
import { countryMeets, countryY } from './realm/country';
import { boxOf, HOME_REACH, inRealm, LOTS, lotOf, placeOn } from './realm/plan';
import { valleyFrom, type Valley } from './valley';

/** a piece of ground, sorted when it is first asked about */
interface Laid { root: THREE.Object3D; index?: GroundIndex }
const sorted = (laid: Laid | null): GroundIndex | null => (laid ? (laid.index ??= indexGround(laid.root)) : null);

let home: Laid | null = null;
/** The land of a place. `over`: a second piece of ground that lies over the first, the hill over a mine. `lastY`: the last height
 *  found there: what stands past the edge of the ground is held at it, for the ground there is metres up a hillside, and 0 is a
 *  fall through the bottom of the map */
interface Place { region: string; ground: Laid | null; over: Laid | null; lastY: number; valley?: Valley | null; plain?: number | null }
/** those of the realm's places whose land is laid */
const lands = new Map<string, Place>();
/** the one the player is in, once its land is laid; none while they are at home or out in the open country */
let visited: Place | null = null;
/** the place they are in, laid or not (standIn) */
let here: string | null = null;

// ---- what changed ----

let version = 0;
const watching = new Set<() => void>();
function changed(): void {
  version++;
  for (const tell of watching) tell();
}

/** a number that is another one whenever a piece of ground has come or gone: what stands on the ground and never moves
 *  asks for its height again then, and at no other time (components/world/useGround.ts) */
export const groundVersion = (): number => version;
export function watchGround(tell: () => void): () => void {
  watching.add(tell);
  return () => { watching.delete(tell); };
}

// ---- the homestead ----

/** lay the homestead's raised land, or take it away */
export function layHomeGround(root: THREE.Object3D | null): void {
  home = root && { root };
  changed();
}

/** The ground's height on the homestead: 0, but on its raised land. That land is sunk into the meadow all round its foot
 *  (data/terrainRegions.ts's DOWNS_SINK), and where it lies below 0 it is the meadow one stands on. */
export function homeGroundY(x: number, z: number): number {
  return atHome(x, z) ? Math.max(0, sorted(home)?.heightAt(x, z) ?? 0) : outsideY(x, z);
}
const atHome = (x: number, z: number): boolean => Math.abs(x) <= HOME_REACH && Math.abs(z) <= HOME_REACH;

/** ...and past the edge of it: the open country, or the land of the place whose square that spot is in. Where that is not laid
 *  yet there is what the country is level with there. */
function outsideY(x: number, z: number): number {
  const place = placeOn(x, z);
  if (!place) return countryY(x, z);
  const land = lands.get(place);
  return land ? heightIn(land, x, z) : 0;
}

/** ...and all of that land from straight above, for its map (atlas/) */
export const surveyHome = (): Survey | null => sorted(home)?.survey() ?? null;

// ---- the place being visited ----

/** Where one floor lies over another, everybody in the place goes by the one the player is on: whoever is with them is there
 *  too, and nobody else is about. Said by their walk (goByFloorOf). */
let beneath = false;
/** whether the player is under ground that lies over other ground: down in the mine, and not on the hill over it */
export const isBeneath = (): boolean => beneath;
/** feet that are no deeper than this under the upper ground are on it, or on their way up to it (metres): less than anybody
 *  has over them who stands beneath it */
const SUNK = 1.5;
const ringOf = (far: number) => Array.from({ length: 8 }, (_, i) => [Math.sin(i * Math.PI / 4) * far, Math.cos(i * Math.PI / 4) * far] as const);
/** it is told in time that somebody comes to it: from so far off (metres) */
const COMING = [[0, 0], ...ringOf(1)] as const;
/** and where there is an opening in it, a shaft or the mouth of a mine, it is no wider than twice this */
const OPENING = ringOf(4.5);

/** The player's feet are at (x, y, z). Before they are asked where they can go. */
export function goByFloorOf(x: number, y: number, z: number): void {
  const over = sorted(visited?.over ?? null);
  if (!over) return;
  const lies = ([dx, dz]: readonly [number, number]): boolean | null => {
    const top = over.heightAt(x + dx, z + dz);
    return top === null ? null : y < top - SUNK;
  };
  for (const near of COMING) {
    const under = lies(near);
    if (under !== null) { beneath = under; return; }
  }
  // It is open over them. If it goes on higher up on two sides, that is a shaft, and if nowhere, the open country. On their way
  // through the mouth of a mine they are where they come from.
  const round = OPENING.map(lies);
  if (!round.includes(true)) beneath = false;
  else if (round.some((under, i) => under && round[(i + 4) % 8])) beneath = true;
}

/** Lay the ground of the place the player has come to. `root` is null where there is none to stand on (0 is, then); `over` is
 *  what lies over it, if anything does. */
export function mountGround(region: string, root: THREE.Object3D | null, over: THREE.Object3D | null = null): void {
  const land = landOf(region, root, over);
  if (lotOf(region)) lands.set(region, land);
  come(region, land);
}
const landOf = (region: string, root: THREE.Object3D | null, over: THREE.Object3D | null): Place => (
  { region, ground: root && { root }, over: over && { root: over }, lastY: 0 }
);

export function unmountGround(): void {
  if (visited) lands.delete(visited.region);
  come(null, null);
}

function come(place: string | null, land: Place | null): void {
  here = place;
  visited = land;
  beneath = false;
  changed();
}

/** Lay the land of a place of the realm, whether the player is there or not; it stays until it is taken up. */
export function layLand(region: string, root: THREE.Object3D | null, over: THREE.Object3D | null = null): void {
  if (!lotOf(region)) return;
  const land = landOf(region, root, over);
  lands.set(region, land);
  if (here === region) come(region, land); else changed();
}
export function takeUpLand(region: string): void {
  if (!lands.delete(region)) return;
  if (visited?.region === region) come(region, null); else changed();
}
/** whether the land of a place of the realm is laid: nobody walks into its square before that */
export const isLaid = (region: string): boolean => lands.has(region);

/** The player is in another place now (null: at home, or out in the open country). A place behind a door lays its own ground when
 *  it comes to that (mountGround), and until then there is none. */
export function standIn(place: string | null): void {
  if (place !== here || (place && visited?.region !== place && lands.has(place))) come(place, (place && lands.get(place)) || null);
}

/** The place the player is in, if its ground is laid, or null. The ground of a place may come some frames after they do (its bake
 *  has to load): ask this first wherever that matters. */
export const getMountedRegion = (): string | null => visited?.region ?? null;

/** the upper ground, for whoever is not beneath it */
const upper = (): GroundIndex | null => (beneath ? null : sorted(visited?.over ?? null));

const floorAt = (x: number, z: number): number | null => sorted(visited?.ground ?? null)?.heightAt(x, z) ?? null;

/** The visited ground's height at (x, z), or null where there is none. Of two floors it is the one that is gone by. On the
 *  upper one that is the lower wherever it has an opening or an end; but `down` there nothing is ground that the lower has
 *  not, for that is rock (isInRock). */
export const visitedGroundAt = (x: number, z: number, down = beneath): number | null => (
  (down ? null : sorted(visited?.over ?? null)?.heightAt(x, z)) ?? floorAt(x, z)
);
/** whether there are two floors there, one over the other */
export const isTwofold = (): boolean => !!visited?.over;

/** whether the upper of two floors lies over a spot: to whoever is beneath it, out of the open and down there with them */
export const isCovered = (x: number, z: number): boolean => (sorted(visited?.over ?? null)?.heightAt(x, z) ?? null) !== null;

/** Whether a spot is in the rock that the player is in the hollows of: under the upper ground, and with no floor. No box says
 *  so, for what is solid of the rock is what one sees of it, its faces: whoever is put past them has all the room they want. */
export const isInRock = (x: number, z: number): boolean => beneath && floorAt(x, z) === null && isCovered(x, z);

/** where a body `r` wide to every side that goes to (x, z) stops for what is higher than `above` in the visited ground:
 *  groundIndex.ts's keepOff */
export function keepOffVisitedGround(x: number, z: number, r: number, above: number): { x: number; z: number } | null {
  const ground = sorted(visited?.ground ?? null), at = ground ? ground.keepOff(x, z, r, above) : { x, z }, over = upper();
  return at && over ? over.keepOff(at.x, at.z, r, above) : at;
}

/** whether a body `r` wide to every side that stands at (x, z) is clear of what is higher than `above` in it */
export const roomOnVisitedGround = (x: number, z: number, r: number, above: number): boolean => (
  (sorted(visited?.ground ?? null)?.roomAt(x, z, r, above) ?? true) && (upper()?.roomAt(x, z, r, above) ?? true));

/** The visited ground from straight above, for its map (atlas/); null when there is none. Of two floors it is the lower one
 *  alone for whoever is `down` there, and for whoever is not the upper one, and the lower wherever that has an opening or an
 *  end: as they go by them (visitedGroundAt). */
export function surveyVisited(down = beneath): Survey | null {
  const ground = sorted(visited?.ground ?? null)?.survey() ?? null, over = down ? null : sorted(visited?.over ?? null)?.survey();
  return ground && over ? overlaid(over, ground) : over ?? ground;
}

/** how far the visited ground reaches, or null when there is none */
export const visitedGroundBounds = (): GroundIndex['bounds'] => sorted(visited?.ground ?? null)?.bounds ?? null;

/** Where people can live at `destination`: its valley, round the spot where a traveller arrives (game/valley.ts). Null
 *  while its ground is not laid, and at a place that names no such spot (the challenge grounds, the Crypt, the arena) or is
 *  nobody's to live in (the places the game has laid itself).
 *  Worked out when it is first asked for. */
export function visitedValley(destination: string | null): Valley | null {
  if (destination === null || isOwnPlace(destination)) return null;
  const place = visited?.region === destination ? visited : lands.get(destination);
  if (!place) return null;
  if (place.valley === undefined) {
    const arrival = TEMPLATE_ARRIVAL_SPAWN[destination], ground = arrival && sorted(place.ground);
    place.valley = ground?.bounds ? valleyFrom((x, z) => ground.heightAt(x, z), ground.bounds, arrival) : null;
  }
  return place.valley;
}

/** How high the plain lies that goes on all round as far as one can see, for whoever looks out over it from a hill
 *  (components/world/Sky.tsx): the open country, and the sea round that, or the one round a challenge ground. Null where there is
 *  none: round the Crypt and the arena there is but what is painted on the sky, if that. */
export function plainLevel(): number | null {
  if (inRealm(here)) return 0;
  if (!visited) return null;
  if (visited.plain === undefined) {
    const reach = isChallengeGround(visited.region) ? visitedGroundBounds() : null;
    visited.plain = reach && visitedGroundAt(reach.minX + 1, reach.minZ + 1);
  }
  return visited.plain;
}

/** Where two pieces of a landscape meet they may leave a hair's breadth of nothing between them. This far to either side
 *  of it is ground again. */
const GAP = 0.25;

/** the height of the land of a place at (x, z), and past its edge the last one found */
function heightIn(place: Place, x: number, z: number): number {
  const at = place === visited ? visitedGroundAt : (px: number, pz: number) => sorted(place.over)?.heightAt(px, pz) ?? sorted(place.ground)?.heightAt(px, pz) ?? null;
  const y = at(x, z) ?? at(x - GAP, z) ?? at(x + GAP, z) ?? at(x, z - GAP) ?? at(x, z + GAP);
  if (y !== null) place.lastY = y;
  return place.lastY;
}

/** The visited ground's height at (x, z), and past its edge the last one found. (In a place of the realm that edge is not the end
 *  of the world: past its square lies the country.) */
export function sampleTemplateGroundY(x: number, z: number): number {
  if (!visited) return 0;
  return lotOf(visited.region) && placeOn(x, z) !== visited.region && visitedGroundAt(x, z) === null ? homeGroundY(x, z) : heightIn(visited, x, z);
}

/** The floor there for whoever walks on it, player, people and duellists alike: the ground, and inside the Battle Dome
 *  its flat floor. That lies level with the ground at the dome's middle, so on a sloped bake whoever stood in the ring
 *  sank beneath it (Storm to her neck).
 *
 *  Only at Storm's own world. */
export function destinationGroundY(x: number, z: number): number {
  const y = sampleTemplateGroundY(x, z);
  return visited?.region === STORM_WORLD ? domeFloorOver(visited, x, z, y) : y;
}
function domeFloorOver(storms: Place, x: number, z: number, y: number): number {
  return isInTheDome(x, z) ? Math.max(y, heightIn(storms, BATTLE_DOME.x, BATTLE_DOME.z) + DOME_FLOOR) : y;
}
/** how high the floor of the dome lies over the ground at its middle (metres), and whether a spot is on it */
const DOME_FLOOR = 0.03;
const isInTheDome = (x: number, z: number): boolean => (x - BATTLE_DOME.x) ** 2 + (z - BATTLE_DOME.z) ** 2 <= (BATTLE_DOME.radius + 1) ** 2;
/** How far along a way, as below, it comes down to that floor in the world that is laid; Infinity if it does not. */
function domeOnTheWay(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const middle = visited?.region === STORM_WORLD ? visitedGroundAt(BATTLE_DOME.x, BATTLE_DOME.z) : null;
  if (middle === null || by >= middle + DOME_FLOOR || ay < middle + DOME_FLOOR) return Infinity;
  const t = (ay - middle - DOME_FLOOR) / (ay - by);
  return isInTheDome(ax + (bx - ax) * t, az + (bz - az) * t) ? t : Infinity;
}

/** the floor at (x, z) in `world`: a building's, a person's or an animal's own, null or nothing at home */
export function groundYIn(world: string | null | undefined, x: number, z: number): number {
  if ((world ?? null) === null) return homeGroundY(x, z);
  // (what is drawn of a place that the player only looks at from outside stands on its own land)
  const land = world === visited?.region ? undefined : lands.get(world!);
  if (!land) return destinationGroundY(x, z);
  const y = heightIn(land, x, z);
  return world === STORM_WORLD ? domeFloorOver(land, x, z, y) : y;
}

/** the feet of somebody who stands on the ground there */
export function onGround(world: string | null | undefined, { x, z }: { x: number; z: number }): { x: number; y: number; z: number } {
  return { x, y: groundYIn(world, x, z), z };
}

/** How far along the straight way from a to b, 0 to 1, it first comes to the ground of `world` (null: home); null where
 *  it stays above it, and in a world whose ground is not laid. Not looked at in steps: no wall is too thin for it. */
export function groundOnTheWay(
  world: string | null, ax: number, ay: number, az: number, bx: number, by: number, bz: number,
): number | null {
  if (world !== null && visited?.region !== world) return null;
  const meetsAny = ({ ground, over }: Place): number => Math.min(
    // (what flies into the mouth of a mine goes beneath the upper ground without ever having been over it)
    sorted(ground)?.meets(ax, ay, az, bx, by, bz) ?? Infinity, (beneath ? null : sorted(over))?.meets(ax, ay, az, bx, by, bz, true) ?? Infinity,
  );
  const its = world === null ? null : visited;
  let first = its ? Math.min(meetsAny(its), domeOnTheWay(ax, ay, az, bx, by, bz)) : Infinity;
  // whatever is all within the square of the place they are in, or behind its door, is over no other ground
  const inside = !!world && (!inRealm(world) || (placeOn(ax, az) === world && placeOn(bx, bz) === world));
  if (!inside) {
    if (atHome(ax, az) && atHome(bx, bz)) first = Math.min(first, ay <= 0 ? 0 : by <= 0 ? ay / (ay - by) : Infinity);
    else {
      first = Math.min(first, countryMeets(ax, ay, az, bx, by, bz));
      for (const [place, land] of lands) {
        const { x0, x1, z0, z1 } = boxOf(LOTS[place as keyof typeof LOTS]);
        if (land !== its && Math.min(ax, bx) <= x1 && Math.max(ax, bx) >= x0 && Math.min(az, bz) <= z1 && Math.max(az, bz) >= z0) first = Math.min(first, meetsAny(land));
      }
    }
    first = Math.min(first, sorted(home)?.meets(ax, ay, az, bx, by, bz) ?? Infinity);
  }
  return first <= 1 ? first : null;
}
