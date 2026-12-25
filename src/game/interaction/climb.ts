// CLN-26 · where a ladder gets you: up onto the highest floor within reach of its top — findTarget's prompt for a ladder and
// performAction's climb both ask climbTargetFor. A floor is whatever is level and solid with room for the player over it
// (game/solids.ts): the walk of a castle's wall, whoever built it, a flat roof, a platform.
import type { useGameStore } from '@/game/store/gameStore';
import { BUILDABLE_BY_ID, heightOf, labAssetId, standsAt } from '@/game/data/buildables';
import { shapeOf } from '@/game/data/shapes';
import { buildingsIn } from '@/game/byWorld';
import { isBuilt, type PlacedBuilding } from '@/game/types';
import { labIsLadder } from '@/game/data/labCapabilities';
import { frameOf } from '@/game/playerPhysics/body';
import { firstMet, levelRound, roomFor, solidAt, topUnder, within } from '@/game/solidGeometry';
import { solidsIn, standingSolids } from '@/game/solids';

/** where a ladder gets you, and what that is a part of */
interface ClimbTarget { x: number; z: number; y: number; what: string }

/** how far above a ladder's own top you can haul yourself over a parapet, and how high over the floor behind it that is at
 *  the most (metres): a wall that is higher is between you and that floor */
const PULL_UP = 1.4, PARAPET = 1.6;
/** a floor less high than this over its foot is not worth a climb */
const HIGHER = 1;
/** how near another ladder is to be one with it (metres) */
const ONE_LADDER = 2;
/** the least there is of a floor to every side of the player's middle */
const FEET = 0.3;
/** where a floor is looked for round the middle of a ladder, from the nearest: so many ways, so far out — the last of them
 *  is over the breastwork of a wall it leans on, and that wall's walk */
const WAYS = 12, OUT = [0, 1.2, 1.8, 2.4, 3, 3.6];
const PROBES = OUT.flatMap((r) => Array.from({ length: r ? WAYS : 1 }, (_, i) => {
  const a = (i / WAYS) * Math.PI * 2;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
}));

/** Where a ladder gets you, if anywhere: null when it leans on nothing, or on nothing you could stand on up there. `info`
 *  learns of something that is too high for it, for which another on top of it may do. */
export function climbTargetFor(
  st: ReturnType<typeof useGameStore.getState>, ladder: PlacedBuilding, info?: { tooHigh?: boolean },
): ClimbTarget | null {
  const { x, y: foot, z } = standsAt(ladder), world = ladder.world ?? null, there = buildingsIn(st.buildings, world).filter(isBuilt);
  // a stacked column of ladders climbs as ONE ladder — that is what makes `stackable: true` on the piece a real answer to a
  // wall too tall for one. And a ladder is a way up, never where one gets to: none of them counts as a floor
  const ladders = there.filter((b) => b === ladder || labIsLadder(labAssetId(b.type))).map((b) => ({ ...standsAt(b), top: heightOf(b.type) }));
  const reach = PULL_UP + Math.max(...ladders.filter((l) => Math.hypot(l.x - x, l.z - z) <= ONE_LADDER).map((l) => l.y + l.top * l.scale));
  const { r, tall, step } = frameOf(false);
  const about = within(solidsIn(world), x, z, OUT.at(-1)! + r).filter((s) => !ladders.some((l) => l.x === s.x && l.y === s.y && l.z === s.z));
  let best: Omit<ClimbTarget, 'what'> | null = null;
  for (const [dx, dz] of PROBES) {
    const at = { x: x + dx, z: z + dz };
    if (info && topUnder(about, at.x, at.z, 0, Infinity) > reach) info.tooHigh = true;
    // a floor farther off is worth it if it is more than a step higher than what has been found
    const least = best ? best.y + step : foot + HIGHER;
    // from the top down, for there may be a floor under a spire that nobody could stand on
    for (let y = topUnder(about, at.x, at.z, 0, reach); y > least; y = topUnder(about, at.x, at.z, 0, y - 1e-6)) {
      if (!levelRound(about, at.x, at.z, y, FEET) || firstMet(about, x, y + PARAPET, z, dx, 0, dz) <= 1) continue;
      if (!roomFor(about, standingSolids(world), at.x, at.z, { r, low: y + step, high: y + tall })) continue;
      best = { ...at, y };
      break;
    }
  }
  if (!best) return null;
  const { x: tx, y: ty, z: tz } = best;
  const of = there.find((b) => {
    const at = standsAt(b);
    return levelRound([solidAt(shapeOf(b.type, false, at.scale), at)], tx, tz, ty, 0);
  });
  return { ...best, what: of ? BUILDABLE_BY_ID[of.type].name : 'wall walk' };
}
