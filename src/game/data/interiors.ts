// Generalised interiors (2026-07-30): KeepInteriorRoom.tsx was a one-off,
// hand-placed room built specifically for the Grand Keep's great hall. This
// is the reusable version of that same pattern — sealed room, teleport in
// and out (no walk-through door, so it can never be stumbled into from
// outside), one door prompt — so any buildable type can offer an enterable
// interior by adding one entry here instead of a bespoke component.
//
// A room is all data: what stands in it is a list of things set down (data/dressing.ts), about its middle, the door on the
// north side of it (-z).
import { SOUTH } from '../facing';
import { MADE, MODELS, crests, type SetDown } from './dressing';
import { KEEP_CHEST_POS, KEEP_ENTER_RANGE, KEEP_INTERIOR, KEEP_THRONE_POS } from './world';
import { hashId } from '@/lib/rng';

export interface InteriorDef {
  /** matches PlacedBuilding.type */
  buildingType: string;
  /** the long form: "You step into {name}." */
  name: string;
  /** the short form: "Enter {doorLabel}" / "Leave {doorLabel}" */
  doorLabel: string;
  halfX: number;
  halfZ: number;
  height: number;
  /** how close to the building's own world position the door prompt reaches —
   *  the Keep's own footprint is large, so its existing KEEP_ENTER_RANGE stays
   *  generous; smaller buildings use the ordinary interact range instead */
  enterRange: number;
  furniture: SetDown[];
  /** the light there is in it besides its torches' */
  glow: { color: string; intensity: number };
}

/** How far the faces of a room's walls are out from its halfX and halfZ (metres). Whoever is in it comes no nearer to them
 *  than KEEP_OFF_WALLS inside halfX and halfZ. */
export const WALLS_OUT = 0.4;
export const KEEP_OFF_WALLS = 0.6;

const QUARTER = Math.PI / 2;
const LID = MADE.table[1];
const ON_A_CRATE = MODELS.crate.size[1];
const ON_A_BARREL = MODELS.barrel.size[1];

/** where the throne and the treasure stand in the great hall, from its middle: what is to be done at them is offered there
 *  (interaction/findTarget.ts) */
const [KEEP_THRONE, KEEP_CHEST] = [KEEP_THRONE_POS, KEEP_CHEST_POS].map(({ x, z }) => ({ x: x - KEEP_INTERIOR.x, z: z - KEEP_INTERIOR.z }));

export const INTERIORS: Record<string, InteriorDef> = {
  keep: {
    buildingType: 'keep', name: 'the great hall of your keep', doorLabel: 'the Keep',
    halfX: KEEP_INTERIOR.halfX, halfZ: KEEP_INTERIOR.halfZ, height: 5,
    enterRange: KEEP_ENTER_RANGE,
    glow: { color: '#ffd9a8', intensity: 0.55 },
    furniture: [
      // the throne on its dais across from the door, the lion to either side of it on the wall
      { what: 'dais', x: 0, z: KEEP_INTERIOR.halfZ + WALLS_OUT - MADE.dais[2] / 2 },
      { what: 'throne', ...KEEP_THRONE, y: MADE.dais[1], yaw: Math.PI },
      ...crests(4.8, KEEP_INTERIOR.halfZ + WALLS_OUT - 0.25, 1.4),
      { what: 'torch', x: -5.2, z: 3.8 },
      { what: 'torch', x: 5.2, z: 3.8 },
      // the treasure on one side, a table laid for four on the other
      { what: 'chest', ...KEEP_CHEST },
      { what: 'table', x: -4.2, z: -0.4 },
      { what: 'bench', x: -5.1, z: -0.4 },
      { what: 'bench', x: -3.3, z: -0.4 },
      { what: 'goblet', x: -4.45, z: -1.2, y: LID },
      { what: 'goblet', x: -3.95, z: -0.8, y: LID },
      { what: 'goblet', x: -4.45, z: 0.1, y: LID },
      { what: 'goblet', x: -3.95, z: 0.5, y: LID },
    ],
  },
  stable: {
    buildingType: 'stable', name: 'the stable', doorLabel: 'the Stable',
    halfX: 3, halfZ: 3.6, height: 3,
    enterRange: 3,
    glow: { color: '#fff2d8', intensity: 0.4 },
    furniture: [
      { what: 'hay', x: -2.8, z: 3.4 },
      { what: 'hay', x: -2.75, z: 2.3, yaw: 0.1 },
      { what: 'hay', x: -1.6, z: 3.4 },
      { what: 'hay', x: -2.2, z: 3.4, y: MADE.hay[1], yaw: 0.05 },
      { what: 'toolRail', x: 3, z: 1.2, yaw: -QUARTER },
      { what: 'barrel', x: 3, z: 3.5 },
    ],
  },
  // Wave 24 · the first four generalised interiors that AREN'T the two the
  // system launched with. `forge` and `market_stall` were the plan's own
  // first picks and both turned out unsafe on inspection: the forge's
  // station consider() sits right after this same block in
  // findTarget's if/continue chain (game/interaction/findTarget.ts), so an interior entry would
  // permanently shadow "Use the Forge" (dead code, not a tie); the market
  // stall's own trade prompt is a separate consider() call that would lose
  // the tie against this block's earlier registration every frame. Picked
  // these four instead because each is verified to have ZERO existing
  // interact of any kind (grepped PlayerController.tsx/gameStore.ts/
  // Enemies.tsx/Defenders.tsx/Emplacements.tsx) — nothing here contests a
  // slot with anything else.
  //
  // enterRange bug (post-ship verify pass) · the first cut of these four sat
  // near each building's declared `size` half-extent, but findTarget's
  // consider() compares straight-line distance to the building's own centre
  // against enterRange, and the player is stopped well short of that centre
  // by REAL collision — `collisionBoxesFor` (buildables.ts), not the
  // declared size. Two of these four (`oc6094-2`, `oc6098b3`) have no entry
  // in the generated public/assets/collision.json at all, so they fall back
  // to the FULL declared bounding box (half sx/2, half sz/2), and `tower`'s
  // real voxelised shape is a hollow ring whose ground-level walls are
  // flush with that same bounding box — in every case bigger than the old
  // enterRange once the player's own PLAYER_RADIUS (0.45, game/data/world.ts)
  // is added on top, so the door prompt could never appear from a real
  // walk-up. Each value below is now `max(halfX, halfZ) + PLAYER_RADIUS`
  // over the ACTUAL collision footprint (not the interior room's halfX/
  // halfZ above, which only size the room you teleport into), plus a
  // ~0.35m margin so all 4 cardinal approaches — and both rotations, since
  // storehouse/oc6098b3 aren't square — clear it with room to spare. Live-
  // verified from all 4 cardinal directions after the change (see Wave 24
  // verify-fix notes).
  storehouse: {
    buildingType: 'storehouse', name: 'the storehouse', doorLabel: 'the Storehouse',
    halfX: 2.2, halfZ: 2.8, height: 2.6,
    // real footprint (no collision.json entry, falls back to declared size
    // [3, 2.4, 4]): half-extents 1.5/2.0 + 0.45 radius = 1.95/2.45 max
    enterRange: 2.8,
    glow: { color: '#fff2d8', intensity: 0.4 },
    furniture: [
      // crates along one wall, two high in places
      { what: 'crate', x: -2.05, z: -2.4 },
      { what: 'crate', x: -2.02, z: -0.95, yaw: 0.04 },
      { what: 'crate', x: -2.05, z: 0.5 },
      { what: 'crate', x: -2.02, z: 1.95, yaw: -0.04 },
      { what: 'crate', x: -2.05, z: -0.9, y: ON_A_CRATE, yaw: -0.03 },
      { what: 'crate', x: -2.03, z: 2, y: ON_A_CRATE, yaw: 0.05 },
      // barrels along the other, and the chest what comes in is counted into
      { what: 'chest', x: 2.2, z: -1.7 },
      { what: 'barrel', x: 2.22, z: 0.6 },
      { what: 'barrel', x: 2.22, z: 1.33 },
      { what: 'barrel', x: 2.22, z: 2.06 },
      { what: 'barrel', x: 2.22, z: 2.8 },
      { what: 'barrel', x: 1.48, z: 2.8 },
      { what: 'barrel', x: 2.22, z: 1.7, y: ON_A_BARREL },
      { what: 'barrel', x: 2.2, z: 2.5, y: ON_A_BARREL },
    ],
  },
  'oc6094-2': {
    buildingType: 'oc6094-2', name: 'a cramped cell', doorLabel: 'the Jail Cell',
    halfX: 1.6, halfZ: 1.8, height: 3,
    // real footprint (no collision.json entry, falls back to declared size
    // [3.2, 6.4, 3.6]): half-extents 1.6/1.8 + 0.45 radius = 2.05/2.25 max
    enterRange: 2.6,
    glow: { color: '#cfc7b0', intensity: 0.32 },
    // a door of bars, half in the wall it closes, and straw to sleep on
    furniture: [
      { what: 'barredDoor', x: 0, z: -2.1 },
      { what: 'pallet', x: 1.45, z: 1.15 },
    ],
  },
  tower: {
    buildingType: 'tower', name: "the watch tower's guard room", doorLabel: 'the Watch Tower',
    halfX: 1.6, halfZ: 1.6, height: 3,
    // real footprint: collision.json's voxelised ring is flush with the
    // declared [4, 8.16, 4] footprint at ground level (no doorway gap) —
    // outer wall face ~1.78 + 0.45 radius = ~2.23
    enterRange: 2.6,
    glow: { color: '#ffe2b0', intensity: 0.38 },
    furniture: [
      { what: 'weaponRail', x: -0.9, z: 1.65, yaw: Math.PI },
      { what: 'barrel', x: 1.6, z: 1.6 },
      { what: 'torch', x: 1.75, z: -1.75 },
    ],
  },
  oc6098b3: {
    buildingType: 'oc6098b3', name: 'the small treasure vault', doorLabel: 'the Jewel Tower',
    halfX: 1.6, halfZ: 1.6, height: 3,
    // real footprint (no collision.json entry, falls back to declared size
    // [2.42, 12, 3.03]): half-extents 1.21/1.515 + 0.45 radius = 1.66/1.97 max
    enterRange: 2.3,
    glow: { color: '#ffd9a8', intensity: 0.5 },
    furniture: [
      { what: 'chest', x: 0.7, z: 1.6, yaw: QUARTER },
      { what: 'chest', x: 1.6, z: 0.1, yaw: 0.05 },
      { what: 'goblet', x: -0.55, z: 1.75 },
      { what: 'goblet', x: -1.7, z: 0.9 },
      { what: 'gem', x: -1.6, z: 1.7 },
      { what: 'gem', x: -1.13, z: 1.75, yaw: 0.6 },
      { what: 'gem', x: 0.95, z: 1.02, yaw: 0.3 },
    ],
  },
};

const POCKET_BASE_X = 85;
const POCKET_BASE_Z = 140;
const POCKET_SPACING = 20;
const POCKET_SLOTS = 20;

/** Where this interior's own sealed room actually lives in world space. The
 *  Keep keeps its long-established fixed spot (KEEP_INTERIOR, world.ts) —
 *  there is only ever one. Every other building gets a deterministic slot
 *  along the same "empty corner of the map" strip instead: harmless even if
 *  two different buildings hash to the same slot, since only the ONE
 *  currently-entered interior ever renders its room — an idle pocket is
 *  just more empty field, indistinguishable from any other. */
export function pocketFor(buildingType: string, buildingId: string): { x: number; z: number } {
  if (buildingType === 'keep') return { x: KEEP_INTERIOR.x, z: KEEP_INTERIOR.z };
  const slot = hashId(buildingId) % POCKET_SLOTS;
  return { x: POCKET_BASE_X + (slot + 1) * POCKET_SPACING, z: POCKET_BASE_Z };
}

/** how far in from the door whoever comes in finds himself (metres): in a small room, half way to its middle */
const WELL_IN = 2;

/** just inside the door, which is on every room's north side, facing further into the room */
export function enterSpawnFor(def: InteriorDef, pocket: { x: number; z: number }) {
  return { x: pocket.x, z: pocket.z - (def.halfZ - Math.min(WELL_IN, def.halfZ / 2)), yaw: SOUTH };
}
