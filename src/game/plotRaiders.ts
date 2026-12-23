// F-19 · how a raider comes to a claimed plot: Defend the Plot's and a settlement raid's, whose core (waveDefense.ts)
// says when one is due and of what kind. He comes up on a ring about the claimed flag — they came up on one about the
// destination's origin, 95-170 m from it — on the ground the player can walk there, with a way on to the flag where the
// grid has one, and makes for the flag (enemyAi/step.ts, by his mob's `plot`).
//
// Apart from waveDefense.ts because it reads the stores, which that cannot (see its head): the two fights' runner
// components hand it in as their `send`.
import type { EnemyKind } from './data/enemies';
import { CLAIM_RADIUS } from './data/buildables';
import { resolveWorldWalkableRects } from './data/templateWalkableFootprint';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { useEnemyStore } from './combat';
import { getNavGridOrNull } from './navgrid';
import { playerState } from './playerState';
import { ringPoint } from './spawnUtil';
import { TEMPLATE_WORLD_SCALE } from './templateBake';
import { getBakeOffset, getMountedRegion } from './templateGround';

/** metres from the flag he comes up at: outside either fight's reach of the plot (7 and 9 m) and within sight of it —
 *  and nearer, where no such place has a way to the flag */
const PLOT_RING: [number, number] = [20, 30];
const NEARER_RING: [number, number] = [10, 20];
/** tries at a place on each: with a wall shut close round the flag, some two in three on the nearer ring are outside it */
const TRIES = 24;
/** he never comes up nearer the player than this */
const CLEAR_OF_PLAYER = 12;

type Point = { x: number; z: number };

/** Whether (x, z) is ground the player can walk at `destId` — playerPhysics/collide.ts's own bounds: the bake's walkable
 *  rects and the claim's square, or with no rects (a challenge ground) the destination's circle. */
function onGround(destId: string, claim: Point, x: number, z: number): boolean {
  const dest = WORLD_DESTINATION_BY_ID[destId];
  if (!dest || getMountedRegion() !== destId) return false;
  const rects = resolveWorldWalkableRects(dest, getBakeOffset(), (dest.worldScale ?? TEMPLATE_WORLD_SCALE) / TEMPLATE_WORLD_SCALE);
  if (!rects) return Math.hypot(x - dest.origin.x, z - dest.origin.z) <= dest.radius;
  return Math.max(Math.abs(x - claim.x), Math.abs(z - claim.z)) <= CLAIM_RADIUS
    || rects.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
}

/** A raider's place about the claimed flag, or null with none found this time: on PLOT_RING with a way to the flag,
 *  else nearer with one, else on either with none — he goes straight at the flag then, as any enemy with no way does.
 *  (The grid is a window round the player: past it, it has nothing to say.) */
export function plotSpot(destId: string, claim: Point): Point | null {
  const grid = getNavGridOrNull(destId);
  const way = (p: Point) => !grid?.inBounds(p.x, p.z) || (grid.isWalkable(p.x, p.z) && grid.reachable(p.x, p.z, claim.x, claim.z));
  for (const [from, to, needsWay] of [[...PLOT_RING, true], [...NEARER_RING, true], [NEARER_RING[0], PLOT_RING[1], false]] as const) {
    for (let i = 0; i < TRIES; i++) {
      const p = ringPoint(claim.x, claim.z, from + Math.random() * (to - from));
      if (Math.hypot(p.x - playerState.x, p.z - playerState.z) < CLEAR_OF_PLAYER) continue;
      if (onGround(destId, claim, p.x, p.z) && (!needsWay || way(p))) return p;
    }
  }
  return null;
}

/** One raider of `kind` sent at the plot claimed at `claim`; false with no place for him this time. */
export function sendPlotRaider(kind: EnemyKind, destId: string, claim: Point): boolean {
  const at = plotSpot(destId, claim);
  if (!at) return false;
  useEnemyStore.getState().spawn(kind, at.x, at.z, false, undefined, false, false, 1, false, destId);
  useEnemyStore.getState().enemies.at(-1)!.mob.plot = { x: claim.x, z: claim.z };
  return true;
}
