'use client';
// What stands in the way of a shot, or of a look: the first of it on a straight way from one spot to another.
//
// All of it has a height here: what is built (by the same boxes that stop the player and shape the navigation grid,
// nav/grid.ts's forEachObstacleBox), what the world puts up itself (game/fixedSolids.ts), and the ground (game/ground.ts).
// The grid itself has none: asked for a shot from the top of a wall, it would find that wall in the way.
//
// A shot in flight asks for the spot (firstInTheWay), and stops there. Two who stand somewhere ask whether the one sees
// the other (inSight), each from where he really stands: on a hillside, up on a wall, 15 m up another world's valley. It
// was asked with everybody 1.2 m above height 0, and so through every wall there is at such a place.
import type { PlacedBuilding } from '../types';
import type { CollisionBox } from '../data/buildables';
import { entersBox } from '@/lib/segmentBox';
import { drawnSolids, fixedSolids, type SolidBox } from '../fixedSolids';
import { groundOnTheWay } from '../ground';
import { useGameStore } from '../store/gameStore';
import { forEachObstacleBox } from './grid';
import { dungeonWallBuildings, ensureDungeonGrid } from './registry';

/** How high over his feet somebody looses a shot, and is aimed at: his chest. The player's own shots leave his hands
 *  (combat/projectiles.ts's muzzleHeight). */
export const GROUND_LOS_Y = 1.2;

/** `turn`: a turned box's own +x in the world, (cos, -sin) of its yaw (the village's huts); absent, axis-aligned */
interface LosBox { cx: number; cz: number; hx: number; hz: number; yBase: number; yTop: number; turn?: { cos: number; sin: number } }

interface LosCache { builtFrom: PlacedBuilding[]; fixed: PlacedBuilding[]; drawn: SolidBox[]; boxes: LosBox[]; }

// One cache per region, each memoized on its own source array's identity —
// exactly the way NavGrid.rebuild() memoizes on `builtFrom === buildings`.
// Keyed by String(region) (null -> "null"), which can never collide with a
// real region id (WORLD_DESTINATION_BY_ID/dungeon ids are code-defined,
// non-empty, and never the literal string "null").
const losCaches = new Map<string, LosCache>();

function losSource(region: string | null): PlacedBuilding[] {
  // Crypt walls are synthesized locally (see dungeonWallBuildings, nav/registry.ts) and
  // never enter the global buildings list, so the dungeon needs its own
  // source — and a fresh descent replaces `dungeonWallBuildings` with a new
  // array, so the identity check below picks up a re-descent for free, same
  // as ensureDungeonGrid()'s own rebuild() call already relies on.
  if (region === 'dungeon') {
    ensureDungeonGrid();
    return dungeonWallBuildings;
  }
  return useGameStore.getState().buildings;
}

function losBoxes(region: string | null): LosBox[] {
  const key = String(region);
  const source = losSource(region);
  // and the walls the world puts up itself (the merchant's camp) — the same
  // list the navigation grid stamps (game/fixedSolids.ts), remembered by its
  // identity the same way
  const fixed = fixedSolids(region);
  // and what the world draws that is no placed piece (the village's huts and the signpost, the keep's pieces standing
  // — a new list whenever the keep's record changes), turned as drawn; a keep piece as high as its wall walk
  const drawn = drawnSolids(region);
  const cached = losCaches.get(key);
  if (cached && cached.builtFrom === source && cached.fixed === fixed && cached.drawn === drawn) return cached.boxes;

  const boxes: LosBox[] = [];
  const add = (b: PlacedBuilding, box: CollisionBox) => {
    boxes.push({
      cx: b.x + (box.ox ?? 0),
      cz: b.z + (box.oz ?? 0),
      hx: box.hx,
      hz: box.hz,
      yBase: (b.y ?? 0) + box.yBase,
      yTop: (b.y ?? 0) + box.yTop,
    });
  };
  forEachObstacleBox(source, region, add);
  forEachObstacleBox(fixed, region, add);
  for (const s of drawn) {
    const turn = s.yaw ? { cos: Math.cos(s.yaw), sin: Math.sin(s.yaw) } : undefined;
    boxes.push({ cx: s.x, cz: s.z, hx: s.hx, hz: s.hz, yBase: 0, yTop: s.top, turn });
  }
  losCaches.set(key, { builtFrom: source, fixed, drawn, boxes });
  return boxes;
}

/** how far along the way from (x, y, z), (dx, dy, dz) long, it enters `box`; null: not at all. A shot is thin: the box is
 *  taken as it is, with no room round it for somebody who walks. */
function entersSolid(x: number, y: number, z: number, dx: number, dy: number, dz: number, box: LosBox): number | null {
  const { cx, cz, hx, hz, yBase, yTop, turn } = box;
  if (!turn) return entersBox(x, y, z, dx, dy, dz, cx - hx, cx + hx, yBase, yTop, cz - hz, cz + hz);
  // from the box's middle, along its own axes: +x along (cos, -sin), +z along (sin, cos)
  const { cos, sin } = turn;
  return entersBox(
    (x - cx) * cos - (z - cz) * sin, y, (x - cx) * sin + (z - cz) * cos,
    dx * cos - dz * sin, dy, dx * sin + dz * cos,
    -hx, hx, yBase, yTop, -hz, hz,
  );
}

/** How far along the straight way from one spot to another, 0 to 1, something in `region` (null: home) first stands in
 *  it: what is built there, what the world put up itself, the ground. Null when the way is clear. */
export function firstInTheWay(
  fromX: number, fromY: number, fromZ: number,
  toX: number, toY: number, toZ: number,
  region: string | null = null,
): number | null {
  const dx = toX - fromX, dy = toY - fromY, dz = toZ - fromZ;
  let first = groundOnTheWay(region, fromX, fromY, fromZ, toX, toY, toZ) ?? Infinity;
  for (const box of losBoxes(region)) {
    const t = entersSolid(fromX, fromY, fromZ, dx, dy, dz, box);
    if (t !== null && t < first) first = t;
  }
  return first <= 1 ? first : null;
}

/** whether nothing stands between one spot and another */
export function hasLineOfSight(
  fromX: number, fromY: number, fromZ: number,
  toX: number, toY: number, toZ: number,
  region: string | null = null,
): boolean {
  return firstInTheWay(fromX, fromY, fromZ, toX, toY, toZ, region) === null;
}

interface Feet { x: number; y: number; z: number }

/** whether one of two who stand in `region` has a clear shot at the other: chest to chest, from where their feet are */
export function inSight(one: Feet, other: Feet, region: string | null = null): boolean {
  return hasLineOfSight(one.x, one.y + GROUND_LOS_Y, one.z, other.x, other.y + GROUND_LOS_Y, other.z, region);
}
