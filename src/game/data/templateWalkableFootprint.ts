// Real terrain-derived walkable footprints for template destinations
// (2026-08-21) — replaces the artificial circular wander clamp
// PlayerController.tsx used to enforce (dest.radius) with the actual
// walkable ground a dedicated classification pass found in each bake's own
// terrain geometry. See scripts/generate-walkable-footprint.mjs (gitignored
// — see that script's own header) for the generation pipeline; this module
// only reads its committed output, templateWalkableFootprint.generated.json.
//
// A LEAF MODULE, deliberately: imports only the generated JSON and worlds.ts.
// game/ground.ts works the rects out in the world once, when a place's ground
// is laid; ask it (visitedWalkable) where the player can walk.
//
// Coordinate convention — matches mapPopulation.generated.json's own
// "bake-local, un-recentred" space exactly (prepare-assets.mjs's header
// comment has the transform derivation): worldX = lab_x * 320,
// worldZ = lab_y * 320 (LAB_METERS_TO_WORLD; the lab's own up axis plays no
// part in a 2D footprint and isn't stored here). A rect still needs THREE
// things applied before it means anything in live world space — dest.origin,
// the destination's own scale (worlds.ts's mapStretch), and the bake's
// recentring offset, which isn't known until the GLB has loaded: see
// resolveWorldWalkableRects below.
import { mapStretch, type WorldDestination } from './worlds';
import footprintData from './templateWalkableFootprint.generated.json';

export interface WalkableRect {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

const FOOTPRINTS = footprintData as Record<string, WalkableRect[]>;

/** raw, un-transformed rects for a destination — bake-local space, exactly
 *  as the generation script wrote them. Returns null (never an empty array)
 *  when this destination has no classified data — every real consumer
 *  treats null as "fall back to the old radius-circle behavior", so a
 *  genuinely-empty classification and "not classified at all" must stay
 *  distinguishable; the generation script itself never writes an empty
 *  array for the same reason (it omits the key instead). */
export function getLocalWalkableRects(destId: string): WalkableRect[] | null {
  return FOOTPRINTS[destId] ?? null;
}

/** the same rects where the destination's bake stands in the world, recentred by `bakeOffset` — see this file's own
 *  header for why neither can be folded into the generated data itself */
export function resolveWorldWalkableRects(dest: WorldDestination, bakeOffset: { x: number; z: number }): WalkableRect[] | null {
  const local = getLocalWalkableRects(dest.id);
  if (!local) return null;
  const k = mapStretch(dest);
  return local.map((r) => ({
    minX: dest.origin.x + r.minX * k + bakeOffset.x,
    maxX: dest.origin.x + r.maxX * k + bakeOffset.x,
    minZ: dest.origin.z + r.minZ * k + bakeOffset.z,
    maxZ: dest.origin.z + r.maxZ * k + bakeOffset.z,
  }));
}
