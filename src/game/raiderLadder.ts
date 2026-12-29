'use client';
// A raider-planted siege ladder: the AI-driven counterpart to the player's
// own placeable Siege Stair (`oc6096-5`, buildables.ts — see
// game/interaction/climb.ts's own `climbTargetFor` for the player's climb mechanic
// this mirrors). Spawned occasionally alongside a bandit/royal raid once the
// home keep has at least one finished wall-walk to put it against, it
// trundles in from outside the wall and plants itself there, then a small
// number of raiders (game/enemyAi/climb.ts's 'climbing' EnemyMob state) climb it to
// reach — and actually threaten — a battlement that was, until this wave,
// unconditional, permanent safety for a keep-stationed defender.
//
// Wave 58 (H4) design doc + addendum — decisions worth keeping visible here:
// - SINGLETON (addendum #7): raiderLadderState is one plain module-level
//   record, exactly like raiderRamState (game/raiderRam.ts) — only ONE
//   ladder/breach point can be active per raid, however many finished
//   wall-walk sockets the keep has. Deliberate, not an oversight.
// - ENEMY-ONLY SET DRESSING (addendum #9): rendered directly from this state
//   (RaiderLadder.tsx), never registered as a PlacedBuilding —
//   the player's own `climbTargetFor` (which only scans `st.buildings`) will
//   never recognize or offer to climb this ladder, even though it renders
//   the very same `isLadder`-flagged `oc6096-5` asset the player can climb
//   elsewhere. Deliberate.
// - AWAY-RAID TRADE-OFF (addendum #10): `Defenders.tsx` never targets or
//   damages `raiderRamState` today, and this inherits the identical
//   limitation — a raid that resolves while the player is at a destination
//   cannot be contested by anything but the player. Bounded consequence: an
//   elevated defender who loses a fight is "downed" for `DOWNED_RECOVER_MS`
//   (game/defenders.ts), same as any other defender-downed cause, not
//   permanently lost.
//
// Can be STOPPED like the ram: real HP, takes melee/bolt damage
// (combat/structures.ts's `hitRaiderProp`), and tips over and burns out
// instead of vanishing the instant its HP hits zero — the part the two
// share is game/raiderProps.ts.
import { useGameStore } from './store/gameStore';
import { KEEP_SITE_ID, siteById, sitePost, siteSocketWorld } from './sites/sites';
import { WALK_HIGH, WALK_LOW } from './navgrid';
import { roomFor } from './solidGeometry';
import { solidsBy } from './solids';
import { exposeDebug } from '@/lib/debugHooks';

const LADDER_MAX_HP = 22;
/** how close a swing or a shaft has to come to count as a hit — same shape
 *  as raiderRam's own RAM_RADIUS */
export const LADDER_RADIUS = 1.1;
/** addendum #8: at most this many raiders climbing at once */
export const MAX_CLIMBERS = 2;
/** addendum #8: a second, queued climber waits this many seconds at the foot
 *  of the rungs before he starts, so the two are not at the same height on
 *  them. (They do still overlap: the first is then under a metre up, on the
 *  very spot — see ROADMAP.md's entry on the raiders' climb.) */
export const CLIMBER_STAGGER = 0.6;
/** how far out from the ground its piece of wall covers (siteSocketWorld's
 *  `across`) the ladder plants its middle: it is 2 m deep itself */
const LADDER_STANDOFF = 1.3;
/** it trundles in from this much further out along the same line, rather
 *  than simply appearing already planted — same "roll in, then hold" shape
 *  as raiderRam.ts */
const LADDER_APPROACH_DIST = 13;

export const raiderLadderState = {
  active: false,
  /** live position while trundling in; once `planted`, sits at baseX/baseZ */
  x: 0, z: 0,
  hp: LADDER_MAX_HP,
  wrecked: false,
  wreckT: 0,
  /** reached baseX/baseZ and stopped — the cross-component
   *  signal game/enemyAi/climb.ts's ladderPull reads (same pattern cedricSiege.ts's own header names) for "raiders
   *  may start climbing" */
  planted: false,
  targetSocketId: '',
  baseX: 0, baseZ: 0,
  /** which way a raider (and the ladder prop itself) faces while planted —
   *  straight into the wall it's leaning on */
  baseYaw: 0,
  /** where a climbing raider ends up: the wall-walk itself */
  topX: 0, topY: 0, topZ: 0,
  /** mob ids (as strings) currently assigned a climb slot (addendum #8),
   *  capped at MAX_CLIMBERS — an entry is pruned once that raider dies or is
   *  removed (game/directors/raidDirector.ts's pruneLadderClimbers), or once
   *  its climb ends, over the top or off a fallen wall (game/enemyAi/climb.ts). */
  climbers: [] as string[],
};

/** Where a ladder for the castle's piece of wall at `socketId` stands and comes from: before the gap of its battlements that a
 *  guard would be posted at (data/posts.ts), and up it one gets in there. Null for a piece that does not stand or has no
 *  wall-walk. */
function ladderAt(socketId: string) {
  const site = siteById(useGameStore.getState(), KEEP_SITE_ID), post = site && sitePost(site, socketId);
  if (!post) return null;
  const { x: wx, z: wz, yaw, across: half } = siteSocketWorld(site, socketId)!;
  // straight out from the wall
  const nx = -Math.sin(yaw), nz = -Math.cos(yaw), out = half + LADDER_STANDOFF - ((post.x - wx) * nx + (post.z - wz) * nz);
  return {
    targetSocketId: socketId,
    baseX: post.x + nx * out,
    baseZ: post.z + nz * out,
    baseYaw: yaw + Math.PI, // faces back into the wall it leans on
    topX: post.x,
    topY: post.y,
    topZ: post.z,
    x: post.x + nx * (out + LADDER_APPROACH_DIST),
    z: post.z + nz * (out + LADDER_APPROACH_DIST),
  };
}

/** A ladder comes for the keep's piece of wall at `socketId`, if one can stand there. */
export function resetRaiderLadder(socketId: string) {
  const at = ladderAt(socketId);
  if (at) Object.assign(raiderLadderState, at, { active: true, hp: LADDER_MAX_HP, wrecked: false, wreckT: 0, planted: false, climbers: [] });
}

/** how much room the ladder takes up on the ground, and whoever is at the foot of its rungs (metres to every side) */
const LADDER_ROOM = 1, CLIMBER_ROOM = 0.5;
const isFree = (x: number, z: number, r: number): boolean => roomFor(solidsBy(null, x, z), [], x, z, { r, low: WALK_LOW, high: WALK_HIGH });
/** Whether nothing the player has built stands where one gets on the ladder. */
export function footIsFree(ladder: Pick<typeof raiderLadderState, 'baseX' | 'baseZ' | 'baseYaw'> = raiderLadderState): boolean {
  const { x, z } = ladderFoot(_foot, undefined, ladder);
  return isFree(x, z, CLIMBER_ROOM);
}
/** Whether there is a wall-walk at a socket of the castle, and room before it for a ladder and whoever climbs it. */
export function takesLadder(socketId: string): boolean {
  const at = ladderAt(socketId);
  return !!at && isFree(at.baseX, at.baseZ, LADDER_ROOM) && footIsFree(at);
}

// ---- the climb: where a raider on the ladder is (game/enemyAi/climb.ts's 'climbing'
// state moves him by this; who climbs, and what becomes of him, is its) ----

/** stage one: up the rungs — x/z hold at the foot of the rungs, only y rises */
export const CLIMB_STAGE1_S = 1.4;
/** stage two: the final haul over the parapet (addendum #5) — x/z moves from
 *  the rungs onto the walkway itself while y finishes the last PULL_UP metres */
export const CLIMB_STAGE2_S = 0.5;
/** mirrors game/interaction/climb.ts's own PULL_UP constant (kept independent rather
 *  than imported, so the raiders' climb isn't coupled to the player's) */
export const CLIMB_PULL_UP = 1.4;
/** How far out from the ladder's middle a raider stands to climb it. The
 *  Siege Stair is a stone frame 2 m deep with its wooden rungs on the face
 *  turned away from the wall — a metre from the middle — and he stands a
 *  body's half-depth clear of them. Until the ladder was drawn (2026-10-08)
 *  nobody could see that he climbed at its middle: inside the frame, up
 *  through its cross-beams. */
export const LADDER_RUNG_REACH = 1.25;

/** The foot of the rungs: where a raider waits his turn, and where he goes
 *  up. `baseYaw` faces the wall and yaw 0 looks down -Z, so (sin, cos) of it
 *  points back out from the wall. */
export function ladderFoot(
  out: { x: number; z: number }, reach = LADDER_RUNG_REACH,
  { baseX, baseZ, baseYaw }: Pick<typeof raiderLadderState, 'baseX' | 'baseZ' | 'baseYaw'> = raiderLadderState,
): { x: number; z: number } {
  out.x = baseX + Math.sin(baseYaw) * reach;
  out.z = baseZ + Math.cos(baseYaw) * reach;
  return out;
}

export interface ClimbPose {
  x: number;
  y: number;
  z: number;
  /** over the top: he stands on the wall-walk, and the climb is done */
  over: boolean;
}

/** climbPose's own scratch for the foot of the rungs */
const _foot = { x: 0, z: 0 };

/** Where a raider is `climbT` seconds into his climb, from the ground height
 *  at the foot of the rungs: waiting his turn there while `climbT` is still
 *  negative (addendum #8's staggered queue), then up the rungs, then hauled
 *  over onto the walk. Written into `out`, which is handed back. */
export function climbPose(climbT: number, groundY: number, out: ClimbPose, reach = LADDER_RUNG_REACH): ClimbPose {
  const l = raiderLadderState;
  const { x: footX, z: footZ } = ladderFoot(_foot, reach);
  const riseTopY = l.topY - CLIMB_PULL_UP;
  out.over = false;
  if (climbT < 0) {
    out.x = footX; out.y = groundY; out.z = footZ;
  } else if (climbT < CLIMB_STAGE1_S) {
    const t = climbT / CLIMB_STAGE1_S;
    out.x = footX; out.y = (1 - t) * groundY + t * riseTopY; out.z = footZ;
  } else if (climbT < CLIMB_STAGE1_S + CLIMB_STAGE2_S) {
    const t = (climbT - CLIMB_STAGE1_S) / CLIMB_STAGE2_S;
    out.x = (1 - t) * footX + t * l.topX;
    out.y = (1 - t) * riseTopY + t * l.topY;
    out.z = (1 - t) * footZ + t * l.topZ;
  } else {
    out.x = l.topX; out.y = l.topY; out.z = l.topZ;
    out.over = true;
  }
  return out;
}

exposeDebug('__kkLadder', raiderLadderState);
