// F-19 · how a raider comes to a claimed plot: Defend the Plot's and a settlement raid's, whose core (waveDefense.ts)
// says when one is due and of what kind. He comes up on a ring about the claimed flag — they came up on one about the
// destination's origin, 95-170 m from it — down in the valley, with a way on to the flag where the grid has one, and
// makes for the flag (enemyAi/step.ts, by his mob's `plot`).
//
// Apart from waveDefense.ts because it reads the stores, which that cannot (see its head): the two fights' runner
// components hand it in as their `send`.
import type { EnemyKind } from './data/enemies';
import { CLAIM_RADIUS } from './data/buildables';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { useEnemyStore } from './combat';
import { getNavGridOrNull } from './navgrid';
import { playerState } from './playerState';
import { ringPoint } from './spawnUtil';
import { getMountedRegion, visitedValley } from './ground';

/** metres from the flag he comes up at: outside either fight's reach of the plot (7 and 9 m) and within sight of it —
 *  and nearer, where there is no such place */
const PLOT_RING: [number, number] = [20, 30];
const NEARER_RING: [number, number] = [10, 20];
/** tries at a place on each */
const TRIES = 24;
/** he never comes up nearer the player than this */
const CLEAR_OF_PLAYER = 12;

type Point = { x: number; z: number };

/** Whether a raider may come up at (x, z): in the valley at `destId` or on the claim itself, or where there is no valley
 *  (a challenge ground) within the circle the player can walk. */
function onGround(destId: string, claim: Point, x: number, z: number): boolean {
  const dest = WORLD_DESTINATION_BY_ID[destId];
  if (!dest || getMountedRegion() !== destId) return false;
  const valley = visitedValley(destId);
  if (!valley) return Math.hypot(x - dest.origin.x, z - dest.origin.z) <= dest.radius;
  return Math.max(Math.abs(x - claim.x), Math.abs(z - claim.z)) <= CLAIM_RADIUS || valley.holds(x, z);
}

/** A raider's place about the claimed flag, or null with none found this time: on the widest land there is about it, so never
 *  inside the walls that the player has built round it. With a gate open in them he has a way to the flag from there, and
 *  with none he goes straight at it, and breaks what bars him (enemyAi/frame.ts's turnsOnIt). On PLOT_RING, or nearer, where
 *  that land does not reach so far out; and anywhere on either, where there is no room.
 *  (The grid is a window round the player: past it, it has nothing to say.) */
export function plotSpot(destId: string, claim: Point): Point | null {
  const grid = getNavGridOrNull(destId);
  const about = ([from, to]: [number, number]) => Array.from({ length: TRIES }, () => ringPoint(claim.x, claim.z, from + Math.random() * (to - from)));
  const places = [...about(PLOT_RING), ...about(NEARER_RING)].filter((p) => (
    Math.hypot(p.x - playerState.x, p.z - playerState.z) >= CLEAR_OF_PLAYER && onGround(destId, claim, p.x, p.z)
  ));
  const land = places.map((p) => (!grid?.inBounds(p.x, p.z) ? null : grid.isWalkable(p.x, p.z) ? grid.landFrom(p.x, p.z) : 0));
  const widest = Math.max(...land.map((much) => much ?? 0));
  return places.find((_, i) => land[i] === null || land[i] === widest) ?? null;
}

/** One raider of `kind` sent at the plot claimed at `claim`; false with no place for him this time. */
export function sendPlotRaider(kind: EnemyKind, destId: string, claim: Point): boolean {
  const at = plotSpot(destId, claim);
  if (!at) return false;
  useEnemyStore.getState().spawn(kind, at.x, at.z, false, undefined, false, false, 1, false, destId);
  useEnemyStore.getState().enemies.at(-1)!.mob.plot = { x: claim.x, z: claim.z };
  return true;
}
