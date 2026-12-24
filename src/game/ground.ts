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
import { BATTLE_DOME } from './data/world';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { resolveWorldWalkableRects, type WalkableRect } from './data/templateWalkableFootprint';
import { indexGround, type GroundIndex } from './groundIndex';

/** a piece of ground, sorted when it is first asked about */
interface Laid { root: THREE.Object3D; index?: GroundIndex }
const sorted = (laid: Laid | null): GroundIndex | null => (laid ? (laid.index ??= indexGround(laid.root)) : null);

let home: Laid | null = null;
let visited: { region: string; ground: Laid | null; walkable: readonly WalkableRect[] | null } | null = null;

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

/** where the visited world's bake was moved to so as to stand in the middle (templateBake.ts): whatever is measured on
 *  the bake itself, its people and props and where one can walk, is that far off too */
const bakeOffset = new THREE.Vector3();
export const getBakeOffset = (): THREE.Vector3 => bakeOffset;

/** Lay the ground of the place the player has come to. `root` is null where there is none to stand on (0 is, then). */
export function mountGround(region: string, root: THREE.Object3D | null, offset?: THREE.Vector3): void {
  bakeOffset.set(offset?.x ?? 0, offset?.y ?? 0, offset?.z ?? 0);
  const dest = WORLD_DESTINATION_BY_ID[region];
  visited = { region, ground: root && { root }, walkable: dest ? resolveWorldWalkableRects(dest, bakeOffset) : null };
  lastY = 0;
  changed();
}

export function unmountGround(): void {
  bakeOffset.set(0, 0, 0);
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

/** how far the visited ground reaches, or null when there is none */
export const visitedGroundBounds = (): GroundIndex['bounds'] => sorted(visited?.ground ?? null)?.bounds ?? null;

/** where the player can walk at `destination`, or null while its ground is not laid, and where nothing says (the
 *  challenge grounds, the Crypt, the arena: a circle bounds those) */
export function visitedWalkable(destination: string | null): readonly WalkableRect[] | null {
  return destination !== null && visited?.region === destination ? visited.walkable : null;
}

/** the visited ground's height at (x, z), and past its edge the last one found */
export function sampleTemplateGroundY(x: number, z: number): number {
  const y = visitedGroundAt(x, z);
  if (y !== null) lastY = y;
  return lastY;
}

/** The floor there for whoever walks on it, player, people and duellists alike: the ground, and inside the Battle Dome
 *  its flat floor. That lies level with the ground at the dome's middle, so on a sloped bake whoever stood in the ring
 *  sank beneath it (Storm to her neck). */
export function destinationGroundY(x: number, z: number): number {
  const y = sampleTemplateGroundY(x, z);
  const dx = x - BATTLE_DOME.x, dz = z - BATTLE_DOME.z;
  if (dx * dx + dz * dz > (BATTLE_DOME.radius + 1) ** 2) return y;
  return Math.max(y, sampleTemplateGroundY(BATTLE_DOME.x, BATTLE_DOME.z) + 0.03);
}

/** the floor at (x, z) in `world`: a building's, a person's or an animal's own, null or nothing at home */
export function groundYIn(world: string | null | undefined, x: number, z: number): number {
  return (world ?? null) === null ? homeGroundY(x, z) : destinationGroundY(x, z);
}
