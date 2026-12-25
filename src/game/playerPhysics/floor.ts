// CLN-26 · what the player stands on: the highest thing at (x, z) a person can stand on given where their feet are
// (floorHeightAt — terrain, placed pieces, the keep's wall walk), and the frame's floor under the player wherever they
// are (floorUnder: at a destination its bake's ground, mounted the home ground, on foot floorHeightAt). Moved from
// PlayerController.tsx as it was.
import { useGameStore } from '@/game/store/gameStore';
import { heightOf, labAssetId, sizeFor } from '@/game/data/buildables';
import {
  PLAYER_RADIUS,
} from '@/game/data/world';
import { buildingsIn } from '@/game/byWorld';
import { goesAlong } from '@/game/carts';
import { isBuilt } from '@/game/types';
import { destinationGroundY, getMountedRegion, homeGroundY } from '@/game/ground';
import { labCanStandOn } from '@/game/data/labCapabilities';
import { keepWalkwayAt } from '@/game/data/keep';
import { pushOutOfBox, roomSolids } from '@/game/fixedSolids';
import { STEP } from '@/game/valley';

export const STEP_UP = 0.55; // max ledge height climbed without jumping

/** Wave 8 · a wall walk's own step allowance, deliberately larger than
 *  STEP_UP. The keep's ring is not one level: a Corner Turret's walk sits at
 *  4.2 and the Crenellated Wall it meets at 3.6 (data/keep.ts), a 0.6m lip
 *  that the ordinary 0.55 ledge rule would refuse — leaving a player who
 *  climbed onto the wall unable to walk round their own castle, which is the
 *  entire point of being up there. */
export const WALKWAY_STEP = 0.8;

/** Wave 12 · floorHeightAt's terrain out-param (see its signature). Same
 *  never-stored-past-the-statement-that-reads-it contract as the movement's
 *  scratch vectors (locomotion.ts), and safe for the same reason: PlayerController is a singleton.
 *  Exported: walk (locomotion.ts) reads it again after floorUnder (is the floor open ground?). */
export const _terrainOut = { y: 0 };

/** highest structure top at (x, z) that the player can stand on given their feet height */
export function floorHeightAt(
  st: ReturnType<typeof useGameStore.getState>,
  x: number,
  z: number,
  feetY: number,
  // Wave 12 · optional out-param for the bare-ground height this resolved
  // against, so the caller can tell "standing on the earth" from "standing on
  // something someone built" without paying for a second terrain probe. Same
  // shape as climbTargetFor's own `info` out-param, and for the same reason:
  // one extra fact for one caller, without changing the return type every
  // other call site would then have to unpack.
  terrain?: { y: number },
): number {
  // Wave 12 · the ground itself, at last. This used to be a literal `let
  // floor = 0` — the single line that made the homestead flat by construction
  // rather than by convention, since nothing below it ever looked at terrain.
  // `homeGroundY` is 0 everywhere except inside a TERRAIN_REGIONS entry
  // (game/data/terrainRegions.ts — Wave 31: the North Downs plus West Fell),
  // so this is exactly the old behaviour with those boxes carved out of it.
  //
  // Terrain is the BASELINE, not a candidate: a building top has to be within
  // STEP_UP to be climbed onto, but you cannot fail to step onto the earth.
  // Everything below still compares against `floor`, so a crate standing on
  // the hillside is measured from the hillside, and a crate at the bottom of
  // it is correctly ignored while you are on top.
  let floor = homeGroundY(x, z);
  if (terrain) terrain.y = floor;
  for (const b of buildingsIn(st.buildings, null)) {
    if (!isBuilt(b) || goesAlong(b.id)) continue; // a construction-site ghost holds no one's weight, nor a cart that is gone
    // whether it is under them comes first: hardly any of a homestead's pieces is
    const [sx, sz] = sizeFor(b.type, b.rot);
    if (Math.abs(b.x - x) > sx / 2 + PLAYER_RADIUS * 0.6) continue;
    if (Math.abs(b.z - z) > sz / 2 + PLAYER_RADIUS * 0.6) continue;
    // the rig lab checked, per asset, whether a minifig can actually stand on
    // a piece — a catapult's arm or a powder barrel is not a floor. Anything
    // the lab didn't chart keeps the old "everything is standable" default.
    if (!labCanStandOn(labAssetId(b.type), true)) continue;
    const top = (b.y ?? 0) + heightOf(b.type);
    if (top <= feetY + STEP_UP && top > floor) floor = top;
  }
  // Wave 8 · the keep's wall walk. Defenders have stood at `KeepPart.walkway`
  // for waves (Defenders.tsx posts them there), but the raised pieces are not
  // PlacedBuildings — they live only in `st.keep` — so the loop above cannot
  // see them and the player fell straight through to the courtyard. This is
  // the only reason the battlement was unreachable; with a floor up there,
  // gravity, walking off the edge and combat.ts's own onBattlement() bonus all
  // work with no further special-casing anywhere.
  const walk = keepWalkwayAt(st.keep, x, z);
  if (walk > floor && walk <= feetY + WALKWAY_STEP) floor = walk;
  // in a room, what stands about in it: the dais of a throne, a crate for whoever jumps up
  for (const s of roomSolids(st)) {
    if (s.top > floor && s.top <= feetY + STEP_UP && pushOutOfBox(s, x, z, PLAYER_RADIUS * 0.6)) floor = s.top;
  }
  return floor;
}

/** G-12b · the bake's ground at (x, z) while the destination the player is at has mounted (its floor, as floorUnder
 *  takes it), else undefined — at home, or in the frames before the bake mounts. */
export function destinationFloorAt(st: ReturnType<typeof useGameStore.getState>, x: number, z: number): number | undefined {
  return st.destination && getMountedRegion() === st.destination ? destinationGroundY(x, z) : undefined;
}

/** as far as the player's shoulders reach, four ways through them */
const ACROSS = [0, 1, 2, 3].map((i) => [Math.cos(i * Math.PI / 4) * PLAYER_RADIUS, Math.sin(i * Math.PI / 4) * PLAYER_RADIUS]);

/** The ground of a visited world as whoever walks on it feels it, their feet at `feetY`: over a crack no wider than their
 *  shoulders reach, it is the crack's edges. There are some where two pieces of a landscape meet, two metres deep: too
 *  deep to climb out of again. */
function footing(x: number, z: number, feetY: number): number {
  let y = destinationGroundY(x, z);
  for (const [dx, dz] of ACROSS) {
    const edge = Math.min(destinationGroundY(x - dx, z - dz), destinationGroundY(x + dx, z + dz));
    if (edge > y && edge <= feetY + STEP) y = edge; // (what is higher is no edge, but walls to either side)
  }
  return y;
}

/** The floor under the player this frame — the frame's floor block, as it was: the eye height `eyeOff` above it is
 *  where the frame then stands or lands them. (And under a cart they have along with them, wherever `p` is then.) */
export function floorUnder(st: ReturnType<typeof useGameStore.getState>, p: { x: number; y: number; z: number }, riding: boolean, eyeOff: number): number {
  let floorY: number;
  if (st.destination) {
    // Not the ground of the place he has left: `destination` is another the moment he travels, and its own is laid some
    // frames after, when its bake has loaded (collide.ts waits for it too). Whatever stood at the new coordinates on
    // the old bake was up to 234 m high, and he was flown up to it and dropped. Until then his floor is where his feet
    // are, so that nothing moves him.
    floorY = getMountedRegion() === st.destination ? footing(p.x, p.z, p.y - eyeOff) : p.y - eyeOff;
  } else if (riding) {
    floorY = _terrainOut.y = homeGroundY(p.x, p.z);
  } else {
    floorY = floorHeightAt(st, p.x, p.z, p.y - eyeOff, _terrainOut);
  }
  return floorY;
}
