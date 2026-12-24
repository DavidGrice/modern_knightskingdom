// Static world layout constants (meters).
import { placeAt } from './worlds';
import { BUILD_REGION } from './buildables';
import { MERCHANT_SPOT } from './trade';

export const WORLD_HALF = 200;          // world spans ±200 on x/z
export const SPAWN: [number, number, number] = [0, 0, 26];
export const EYE_HEIGHT = 1.6;

export const POND = { x: 52, z: 42, radius: 8 };
// A short wooden dock from the old shore-side fishing sign running along
// the pond's edge, so fishing means standing at the water's edge looking
// out over it rather than interacting with a signpost on dry land (see
// ResourceNodes.tsx's FishingSpot and the player's pond-collision (game/playerPhysics/collide.ts)
// corridor exception). Both ends sit at the same ~8.5m radius from POND's
// center (right at the bank) — a straight radial dock plunged toward the
// pond's middle instead (old endpoint sat at radius ~4, well inside the
// water), which is exactly the "goes into the pond" bug reported in
// Phase 18; this one runs tangentially alongside the shore instead.
export const FISHING_DOCK = {
  startX: 45.5, startZ: 36.5, // shore end (the old sign spot)
  // Requested 2026-07-30: shortened from the original (49.33, 33.91) — still
  // re-projected onto the same ~8.5m shore radius (not just interpolated
  // straight-line, which would have drifted a hair toward the water) so the
  // "goes into the pond" bug two comments up can't come back.
  endX: 47.44, endZ: 34.81,   // far end, along the bank, not toward the center
  yaw: 2.2874,                // recomputed to match the shortened endpoint's own direction
  halfWidth: 0.6,
};
// The brook, from the pond's northeast edge out to the spring mound. Was two
// local consts inside Stream() (now HomeMeadowWater.tsx) until Wave 5 needed the same line
// outside a 'use client' component — filling a pail is an interaction, and
// the interaction system (game/interaction/findTarget.ts) has to know where the water actually runs. Stream()
// draws from these exact values, so the strip and the interact can't drift.
export const BROOK = {
  startX: POND.x + 6.5, startZ: POND.z + 3, // pond-edge end
  endX: 140, endZ: 68,                      // spring end
};

/** where the King holds court (his NpcDef stands there too): whoever is to be knighted is put before him */
export const NPC_KING = placeAt('template-01', 'king');

export const INTERACT_RANGE = 3.4;
// the player's own collision radius — PlayerController.tsx's until CLN-26 moved it here, beside the other
// player-scale numbers. Exported (Wave 59, H3) so HomeMeadowWater.tsx's real dug-water hole can dev-assert
// its own hole-margin against the actual, live constant rather than a
// remembered copy of the number.
export const PLAYER_RADIUS = 0.45;
export const STATION_RANGE = 4.5;
// Wave 17 #2 · fishing needs a tighter bubble than the general INTERACT_RANGE.
// The pond's south shore sits only ~2m past the east road's rendered tile
// footprint (Road.tsx's 12.8m baseplate squares, not the narrower logical
// ROAD_HALF_WIDTH corridor), and the one fishspot node is only 2.81m from
// that tile's own edge — under the full 3.4m range, so "Cast your line" was
// winning while standing on the road. 1.5m keeps both the dock's fixed point
// and the shoreline ring check (below) short of that gap on both sides while
// still reaching the real bank right next to the dock.
export const FISH_CAST_RANGE = 1.5;

// verify-fix (Wave 45, B3) · the 4 generalised-interior resident quest-givers
// (INTERIOR_RESIDENTS, data/npcs.ts) also need a tighter bubble than the
// general INTERACT_RANGE, for the opposite reason FISH_CAST_RANGE does: 3 of
// those 4 rooms (Watch Tower, Jail Cell, Jewel Tower — data/interiors.ts's
// own halfX/halfZ) are small enough that the full 3.4m range reaches every
// wall from a centrally-placed resident, so the plain "Leave the X" fallback
// (game/interaction/findTarget.ts, checked right after the resident) could
// never win anywhere in the room — live-verified during that wave's own
// verify pass (every corner of all 3 rooms returned "Talk to <resident>",
// never the exit prompt). The worst-case real, movement-clamped floor space
// in any of the 4 rooms still leaves ~1.9m of clearance past this range in
// every case (re-verified against each room's own halfX/halfZ and each
// resident's own local stand-point — data/interiors.ts, INTERIOR_RESIDENTS),
// so a corner far enough from the resident to read "Leave" always exists.
export const RESIDENT_TALK_RANGE = 1.5;

// The Grand Keep's great hall: a fixed, always-present interior fixture
// tucked in an empty corner of the map (outside the tree ring, mining field,
// pond and homestead). Entering/exiting is a teleport (see worldSlice's
// enterInterior/exitInterior), not a walk-through door, so the room stays fully
// sealed and can't be stumbled into from outside.
export const KEEP_INTERIOR = { x: 85, z: 85, halfX: 6, halfZ: 5 };
export const KEEP_CHEST_POS = { x: KEEP_INTERIOR.x + 3.3, z: KEEP_INTERIOR.z + 2.6 };
// beside the throne (see KeepInteriorRoom.tsx's Throne(), at local (0, halfZ-1.2))
export const KEEP_THRONE_POS = { x: KEEP_INTERIOR.x + 1.6, z: KEEP_INTERIOR.z + (KEEP_INTERIOR.halfZ - 1.2) };
export const KEEP_ENTER_RANGE = 6; // the keep footprint is large; allow reaching it from its base

// A travel signpost near spawn opens the map of the nine original template
// worlds (see game/data/worlds.ts) as visitable destinations.
// Deliberately OUTSIDE the homestead build region (BUILD_REGION spans
// x/z ±30 — see data/buildables.ts): it used to stand at (-14, 18), inside
// the grid, occupying a build square the player could never clear. Kept a
// short walk from SPAWN (0, 26) so it is still the first thing you meet.
// FIXED_WORLD_PROPS below asserts this stays true.
export const SIGNPOST = { x: -16, z: 36 };
/** half the signpost's breadth and depth as drawn (Signpost.tsx: its board, 0.9 m across, on the pole's foot) */
export const SIGNPOST_HALF = { x: 0.45, z: 0.15 };
/** the top of the signpost's board as drawn (Signpost.tsx: 0.62 m tall, centred 1.55 m up) */
export const SIGNPOST_TOP = 1.55 + 0.62 / 2;

// Alric's and Beda's huts, drawn by StarterVillage.tsx: the small corner piece of castle wall (mc001) drawn 2.6 m tall,
// turned to face their corner. Kept here as data, for the same reason as the clear zone below, so that they can be
// solid (game/fixedSolids.ts's drawnSolids, which the signpost is too) and the merchant's way (nav/wideSolids.ts) can
// keep his team clear of them. VILLAGE_HUT_HALF is half the side of the square each stands on: mc001 is 3.2 m square
// at its catalogue height of 3.84 m (data/buildables/catalog.ts), scaled to the hut's.
export const VILLAGE_HUT_HEIGHT = 2.6;
export const VILLAGE_HUT_HALF = (3.2 / 2) * (VILLAGE_HUT_HEIGHT / 3.84);
export const VILLAGE_HUTS: { x: number; z: number; yaw: number }[] = [
  { x: -41.5, z: 36.5, yaw: Math.PI * 0.2 }, // Alric's
  { x: -34, z: 44, yaw: Math.PI * 1.3 },     // Beda's
];

// O3 · Alric and Beda's home corner (their StarterVillage.tsx hut props, and
// their own standing spot from data/npcs.ts) is neither in BUILD_REGION nor
// in any GROUNDS section, so neither of seedNodes' two scatter passes ever
// knew it existed. The general scatter can land anywhere outside the build
// grid, and the road's own verge-tree pass places trunks in a band 4.4-6.0m
// off the carriageway with no idea what already stands there — the western
// leg of the road happens to run right past this corner (SIGNPOST is at
// (-16, 36), and the road's westward cells put a verge band within a couple
// of metres of Beda's hut). A tree landing on a hut is what a coding agent
// would call a footprint-collision test that was simply never asked for.
// Kept as plain data (not read from StarterVillage.tsx, a 'use client'
// component) for the same reason road.ts keeps its own route data out of the
// road renderer: the store's seedNodes must not pull React/three.js in.
export const STARTER_VILLAGE_CLEAR: { x: number; z: number; r: number }[] = [
  { x: VILLAGE_HUTS[0].x, z: VILLAGE_HUTS[0].z, r: 4.5 }, // Alric's hut (mc001.glb)
  { x: -40, z: 38, r: 3 },       // Alric himself (data/npcs.ts)
  { x: VILLAGE_HUTS[1].x, z: VILLAGE_HUTS[1].z, r: 4.5 }, // Beda's hut (mc001.glb)
  // Beda herself (data/cast/village.ts) — she stands half a metre off this on each axis since her hut became solid,
  // well inside it still; it is left where it was, so the trees seeded round it stand where they did
  { x: -35, z: 42, r: 3 },
];

/** Cedric the Bull's camp, before the gate of the Rival Castle (CedricCamp.tsx) */
export const CEDRIC_WORLD = 'template-05';
export const CEDRIC_CAMP = placeAt(CEDRIC_WORLD, 'cedric');
export const CEDRIC_REVEAL_QUEST = 'knights_arms';
export const CEDRIC_INTERACT_RANGE = 5;

/** Princess Storm's Battle Dome at the Sister Keep: a ring of walls round a floor, `radius` metres of it (BattleDome.tsx) */
export const STORM_WORLD = 'template-06';
export const BATTLE_DOME = { ...placeAt(STORM_WORLD, 'dome'), radius: 9 };

/** Fixed world props that must never stand inside the buildable region.
 *  Checked once in development — a prop inside the grid silently eats a
 *  build square the player has no way to clear, and the region is due to
 *  grow, so this needs to fail loudly rather than be re-found by eye. */
const FIXED_WORLD_PROPS: { name: string; x: number; z: number }[] = [
  { name: 'SIGNPOST', x: SIGNPOST.x, z: SIGNPOST.z },
  { name: 'POND', x: POND.x, z: POND.z },
  { name: 'FISHING_DOCK', x: FISHING_DOCK.startX, z: FISHING_DOCK.startZ },
  // Wave 46 (B4) · the merchant's new walled camp (MerchantCamp.tsx) — well
  // outside BUILD_REGION today, but the region is due to grow (see this
  // guard's own doc above), same reasoning as every other entry here.
  { name: 'MERCHANT_CAMP', x: MERCHANT_SPOT.x, z: MERCHANT_SPOT.z },
];

// Dev-only guard for the rule above. It is here and not beside BUILD_REGION because worlds.ts, which this file builds on,
// leads to buildables.ts (by way of dungeon.ts): buildables.ts must import nothing from here.
if (process.env.NODE_ENV !== 'production') {
  const bad = FIXED_WORLD_PROPS.filter(
    (p) => p.x >= BUILD_REGION.minX && p.x <= BUILD_REGION.maxX
      && p.z >= BUILD_REGION.minZ && p.z <= BUILD_REGION.maxZ,
  );
  if (bad.length) {
    console.warn(
      '[buildables] fixed world prop(s) inside BUILD_REGION — they will occupy '
      + 'build squares the player cannot clear: '
      + bad.map((p) => `${p.name} (${p.x}, ${p.z})`).join(', '),
    );
  }
}
