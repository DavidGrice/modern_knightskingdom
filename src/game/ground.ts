'use client';
// The ground everyone in the world stands on, and the one place that says how high it is.
//
// There are two pieces of it. The homestead is flat, at 0, but for its raised land (components/world/TerrainRegions.tsx).
// The place the player is visiting brings its own (TemplateWorld.tsx): a world's bake, the Crypt's floors, the arena's
// sand. Whoever draws a piece lays it here once it stands, as the group that holds the ground AND NOTHING ELSE: anything
// else in that group lifts whoever walks into it onto its top.
//
// A leaf: three, data tables and the index. The store reads it (slices/buildSlice.ts), so nothing here may lead back to
// the store. These functions lived in TemplateWorld.tsx once, whose imports do, and the game crashed on its first page
// ("Cannot access 'useGameStore' before initialization").
import * as THREE from 'three';
import { BATTLE_DOME, STORM_WORLD } from './data/world';
import { isOpenWorld, TEMPLATE_ARRIVAL_SPAWN } from './data/worlds';
import { indexGround, type GroundIndex } from './groundIndex';
import { valleyFrom, type Valley } from './valley';

/** a piece of ground, sorted when it is first asked about */
interface Laid { root: THREE.Object3D; index?: GroundIndex }
const sorted = (laid: Laid | null): GroundIndex | null => (laid ? (laid.index ??= indexGround(laid.root)) : null);

let home: Laid | null = null;
let visited: { region: string; ground: Laid | null; valley?: Valley | null; plain?: number | null } | null = null;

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
  return Math.max(0, sorted(home)?.heightAt(x, z) ?? 0);
}

// ---- the place being visited ----

/** the last height found here: what stands past the edge of the ground is held at it, for the ground there is metres
 *  up a hillside, and 0 is a fall through the bottom of the map */
let lastY = 0;

/** Lay the ground of the place the player has come to. `root` is null where there is none to stand on (0 is, then). */
export function mountGround(region: string, root: THREE.Object3D | null): void {
  visited = { region, ground: root && { root } };
  lastY = 0;
  changed();
}

export function unmountGround(): void {
  visited = null;
  lastY = 0;
  changed();
}

/** The place whose ground is laid, or null. A place's ground comes some frames after the player does (its bake has to
 *  load), and until then what is here belongs to the place he left: ask this first wherever that matters. */
export const getMountedRegion = (): string | null => visited?.region ?? null;

/** the visited ground's height at (x, z), or null where there is none */
export function visitedGroundAt(x: number, z: number): number | null {
  return sorted(visited?.ground ?? null)?.heightAt(x, z) ?? null;
}

/** where a body `r` wide to every side that goes to (x, z) stops for what is higher than `above` in the visited ground:
 *  groundIndex.ts's keepOff */
export function keepOffVisitedGround(x: number, z: number, r: number, above: number): { x: number; z: number } | null {
  const ground = sorted(visited?.ground ?? null);
  return ground ? ground.keepOff(x, z, r, above) : { x, z };
}

/** whether a body `r` wide to every side that stands at (x, z) is clear of what is higher than `above` in it */
export const roomOnVisitedGround = (x: number, z: number, r: number, above: number): boolean => (
  sorted(visited?.ground ?? null)?.roomAt(x, z, r, above) ?? true);

/** how far the visited ground reaches, or null when there is none */
export const visitedGroundBounds = (): GroundIndex['bounds'] => sorted(visited?.ground ?? null)?.bounds ?? null;

/** Where people can live at `destination`: its valley, round the spot where a traveller arrives (game/valley.ts). Null
 *  while its ground is not laid, and at a place that names no such spot (the challenge grounds, the Crypt, the arena).
 *  Worked out when it is first asked for. */
export function visitedValley(destination: string | null): Valley | null {
  if (destination === null || visited?.region !== destination) return null;
  if (visited.valley === undefined) {
    const arrival = TEMPLATE_ARRIVAL_SPAWN[destination], reach = arrival && visitedGroundBounds();
    visited.valley = reach ? valleyFrom(visitedGroundAt, reach, arrival) : null;
  }
  return visited.valley;
}

/** How high the plain lies that goes on all round as far as one can see, for whoever looks out over it from a hill
 *  (components/world/Sky.tsx): the homestead's meadow, or the one round an open world's mountains (missingGround.ts). Null
 *  where there is none: past a challenge ground there is but the land that is painted on the sky. */
export function plainLevel(): number | null {
  if (!visited) return 0;
  if (visited.plain === undefined) {
    const reach = isOpenWorld(visited.region) ? visitedGroundBounds() : null;
    visited.plain = reach && visitedGroundAt(reach.minX + 1, reach.minZ + 1);
  }
  return visited.plain;
}

/** Where two pieces of a landscape meet they may leave a hair's breadth of nothing between them. This far to either side
 *  of it is ground again. */
const GAP = 0.25;

/** the visited ground's height at (x, z), and past its edge the last one found */
export function sampleTemplateGroundY(x: number, z: number): number {
  const y = visitedGroundAt(x, z)
    ?? visitedGroundAt(x - GAP, z) ?? visitedGroundAt(x + GAP, z) ?? visitedGroundAt(x, z - GAP) ?? visitedGroundAt(x, z + GAP);
  if (y !== null) lastY = y;
  return lastY;
}

/** The floor there for whoever walks on it, player, people and duellists alike: the ground, and inside the Battle Dome
 *  its flat floor. That lies level with the ground at the dome's middle, so on a sloped bake whoever stood in the ring
 *  sank beneath it (Storm to her neck).
 *
 *  Only at Storm's own world: the worlds lie side by side, closer than they are wide, and only one is there at a time. The
 *  dome's spot is on the eastern edge of Cedric's as well, where its floor was a step up into the air. */
export function destinationGroundY(x: number, z: number): number {
  const y = sampleTemplateGroundY(x, z);
  if (visited?.region !== STORM_WORLD) return y;
  const dx = x - BATTLE_DOME.x, dz = z - BATTLE_DOME.z;
  if (dx * dx + dz * dz > (BATTLE_DOME.radius + 1) ** 2) return y;
  return Math.max(y, sampleTemplateGroundY(BATTLE_DOME.x, BATTLE_DOME.z) + 0.03);
}

/** the floor at (x, z) in `world`: a building's, a person's or an animal's own, null or nothing at home */
export function groundYIn(world: string | null | undefined, x: number, z: number): number {
  return (world ?? null) === null ? homeGroundY(x, z) : destinationGroundY(x, z);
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
  if (world !== null) {
    return visited?.region === world ? sorted(visited.ground)?.meets(ax, ay, az, bx, by, bz) ?? null : null;
  }
  const hill = sorted(home)?.meets(ax, ay, az, bx, by, bz) ?? Infinity;
  const meadow = ay <= 0 ? 0 : by <= 0 ? ay / (ay - by) : Infinity;
  const first = Math.min(hill, meadow);
  return first <= 1 ? first : null;
}
