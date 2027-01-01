'use client';
// CLN-14 · which NavGrid serves which region (home, each destination's window grid, the Crypt), moved verbatim out
// of game/navgrid.ts.
import { isOwnPlace, SCOPED_DESTINATIONS, WORLD_DESTINATION_BY_ID } from '../data/worlds';
import { dungeonState, type DungeonLayout } from '../dungeon';
import navgridConfig from '../../ai/config/navgrid.json';
import { CELL, HOME_HALF, NavGrid } from './grid';

// ---------------------------------------------------------------------------
// Registry + backward-compatible top-level API.
// ---------------------------------------------------------------------------

const homeGrid = new NavGrid({ region: null, originX: 0, originZ: 0, halfExtent: HOME_HALF, cellSize: CELL });
/** How many cells the home grid holds: the most a search across it can ever visit — the cap for one that knows there is a
 *  way (navReachable) and must not give up short of it, yet must end. */
export const HOME_NAV_CELLS = homeGrid.dim * homeGrid.dim;

// Phase 2, iteration 2.4 — destination window grids, lazily created and
// cached per region so revisiting a template reuses its previous grid
// (and whatever position it last recentred to) rather than starting fresh.
// Keyed by region id, matching WORLD_DESTINATIONS' own `id` field.
const destinationGrids = new Map<string, NavGrid>();

// Phase 2, iteration 2.6 — the Sealed Crypt's own grid, cached separately
// from destinationGrids since it is fixed-mode (never recentres) and, per
// its own blurb ("no two descents are the same"), a FRESH layout with a
// different branching shape (5-8 total rooms, see dungeon.ts) generates on
// every entry. The cache below is keyed by `layout.seed`, not just "has a
// grid been built once" — a stale grid from a previous descent must not
// survive into a new one with a different shape.
let dungeonGrid: NavGrid | null = null;

let dungeonGridSeed: number | null = null;

/** AABB over every room and corridor footprint in a generated layout, with a
 *  margin so a wall right at the edge is not clipped. The layout (redesigned
 *  2026-07-27, see dungeon.ts's own module doc) is a branching tree of
 *  variously-sized rooms, not a straight corridor, so a square grid centred
 *  on this AABB can waste real cells when the tree happens to grow lopsided
 *  — accepted rather than giving NavGrid rectangular bounds, which no other
 *  caller needs and which would touch toCellX/toCellZ/inBounds/
 *  clampToBounds/idx together. A few hundred KB of scratch arrays for one
 *  Crypt grid, rebuilt only on descent, is not a real cost. Rooms and
 *  corridors alone fully bound every wall too — a wall is always placed on
 *  its owning room's own face, never past it. */
function dungeonLayoutBounds(layout: DungeonLayout): { originX: number; originZ: number; halfExtent: number } {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const r of layout.rooms) {
    minX = Math.min(minX, r.cx - r.halfX);
    maxX = Math.max(maxX, r.cx + r.halfX);
    minZ = Math.min(minZ, r.cz - r.halfZ);
    maxZ = Math.max(maxZ, r.cz + r.halfZ);
  }
  for (const c of layout.corridors) {
    minX = Math.min(minX, c.x0);
    maxX = Math.max(maxX, c.x1);
    minZ = Math.min(minZ, c.z0);
    maxZ = Math.max(maxZ, c.z1);
  }
  const margin = 4;
  return {
    originX: (minX + maxX) / 2,
    originZ: (minZ + maxZ) / 2,
    halfExtent: Math.max(maxX - minX, maxZ - minZ) / 2 + margin,
  };
}

/** Build (or reuse) the Crypt's NavGrid for the CURRENTLY generated layout.
 *  Returns null if no layout has been generated yet (dungeonState.layout is
 *  null — the player has not entered, or the last descent's layout was
 *  cleared by resetDungeon() and a new one has not generated yet). */
export function ensureDungeonGrid(): NavGrid | null {
  const layout = dungeonState.layout;
  if (!layout) { dungeonGrid = null; dungeonGridSeed = null; return null; }
  if (dungeonGrid && dungeonGridSeed === layout.seed) return dungeonGrid;

  const bounds = dungeonLayoutBounds(layout);
  dungeonGrid = new NavGrid({
    region: 'dungeon',
    originX: bounds.originX,
    originZ: bounds.originZ,
    halfExtent: bounds.halfExtent,
    cellSize: navgridConfig.crypt.cellSize,
    mode: 'fixed',
  });
  dungeonGridSeed = layout.seed;
  dungeonGrid.rebuild(); // (its walls are as they were laid out: once is enough)
  return dungeonGrid;
}

export function getNavGrid(region: string | null): NavGrid {
  if (region === null) return homeGrid;

  if (region === 'dungeon') {
    const grid = ensureDungeonGrid();
    if (!grid) {
      throw new Error('getNavGrid: no Crypt layout generated yet (dungeonState.layout is null) — enter the Sealed Crypt first.');
    }
    return grid;
  }

  const cached = destinationGrids.get(region);
  if (cached) return cached;

  const dest = WORLD_DESTINATION_BY_ID[region];
  if (!dest) {
    throw new Error(`getNavGrid: "${region}" is not a known destination (checked WORLD_DESTINATION_BY_ID).`);
  }

  // Start centred on the destination's own declared teleport origin — a
  // reasonable first approximation of "where the player is," corrected to
  // their exact position by the first recentre() call after they actually
  // arrive (see recentre()'s own comment).
  const cfg = navgridConfig.destination;
  const grid = new NavGrid({
    region,
    originX: dest.origin.x,
    originZ: dest.origin.z,
    halfExtent: cfg.halfExtent,
    cellSize: isOwnPlace(region) ? cfg.amongBricks : cfg.cellSize,
    mode: 'window',
    recentreAt: cfg.recentreAt,
    maxStep: cfg.maxStep,
  });
  destinationGrids.set(region, grid);
  return grid;
}

/** `getNavGrid`, failing OPEN: null instead of a throw for an unknown region, or for the Crypt before a layout has
 *  generated. Every AI caller wants exactly this — a throw inside a think tick or a render frame takes down the
 *  scheduler for every agent, not just the one asking — and "no grid" has a sensible meaning at each call site (no
 *  walkability opinion, nothing known to block sight, no anchor). CLN-14 · replaces six hand-copied try/catch
 *  wrappers (AnchorResolution, Locomotion, VisionSensor, takeCover, wander, roam). */
export function getNavGridOrNull(region: string | null): NavGrid | null {
  try {
    return getNavGrid(region);
  } catch {
    return null;
  }
}

export function navBlocked(x: number, z: number): boolean {
  if (!homeGrid.inBounds(x, z)) return false;
  return !homeGrid.isWalkable(x, z);
}

/** the home grid kept in step with what is solid there (NavGrid.rebuild) */
export function rebuildNav(): void {
  homeGrid.rebuild();
}

/** Whether there is any way across the home grid from one point to another (NavGrid.reachable) — which findPath's null,
 *  given at its cap too, does not say. */
export function navReachable(sx: number, sz: number, tx: number, tz: number): boolean {
  return homeGrid.reachable(sx, sz, tx, tz);
}

/** ...and for one of the player's own people, to whom his gates and doors are not shut (NavGrid.ownReachable). */
export function navOwnReachable(sx: number, sz: number, tx: number, tz: number): boolean {
  return homeGrid.ownReachable(sx, sz, tx, tz);
}
/** what the ways at home were made from: another object each time they are made anew */
export const navMade = (): object => homeGrid.made;

/** Which part of home one gets about in from a spot (NavGrid.regionBy): the same number for all of them, and -1 for none. */
export function navRegion(x: number, z: number): number {
  return homeGrid.regionBy(x, z);
}

/** How much ground at home one gets to from a spot (NavGrid.landFrom). */
export function navLand(x: number, z: number): number {
  return homeGrid.landFrom(x, z);
}

/** Whether a spot at home is in a nook that no way leads into (NavGrid.isShutAway). */
export function navShutAway(x: number, z: number): boolean {
  return homeGrid.isShutAway(x, z);
}

/** A way across the home grid (NavGrid.findPath; `wide`: for a wide walker, the merchant leading his team). */
export function findPath(
  sx: number, sz: number, tx: number, tz: number, maxNodes?: number, wide = false,
): { x: number; z: number }[] | null {
  return homeGrid.findPath(sx, sz, tx, tz, maxNodes, 0, wide);
}

/** The grid that the foes of a world go by, if it has one: a destination's is there once the player has been, the Crypt's as
 *  long as they are down there, and the arena has none. */
function foesGrid(region: string | null): NavGrid | null {
  if (region === null) return homeGrid;
  return region === 'dungeon' ? ensureDungeonGrid() : SCOPED_DESTINATIONS.has(region) ? destinationGrids.get(region) ?? null : null;
}

/** G-15b · a way across a destination's own grid — its window round the player — for an enemy in that world, who went
 *  straight at his mark through all that stands there (home's grid has no cell there). Null where there is no such grid. */
export function findPathIn(
  region: string, sx: number, sz: number, tx: number, tz: number, maxNodes?: number,
): { x: number; z: number }[] | null {
  return foesGrid(region)?.findPath(sx, sz, tx, tz, maxNodes) ?? null;
}

/** Whether there is any way from one point of a world to another (NavGrid.reachable); none is known of where there is no grid. */
export function navReachableIn(region: string | null, sx: number, sz: number, tx: number, tz: number): boolean {
  return foesGrid(region)?.reachable(sx, sz, tx, tz) ?? false;
}

/** Whether somebody could go straight from one point of a world to another (NavGrid.isOpenTo), and `clear`
 *  of the trees and rocks too. Where there is no grid nothing is known to be in the way. */
export function navOpen(region: string | null, ax: number, az: number, bx: number, bz: number, clear = false): boolean {
  return foesGrid(region)?.isOpenTo(ax, az, bx, bz, clear) ?? true;
}
