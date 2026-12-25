'use client';
// What stands in the way of a shot, or of a look: the first of it on a straight way from one spot to another, be it anything
// solid (game/solids.ts) or the ground (game/ground.ts).
//
// All of it has a height here. The walkers' grid has none: asked for a shot from the top of a wall, it would find that wall
// in the way.
//
// A shot in flight asks for the spot (firstInTheWay), and stops there. Two who stand somewhere ask whether the one can shoot
// at the other (inSight), each from where they really stand: on a hillside, up on a wall, 15 m up another world's valley.
import { groundOnTheWay } from '../ground';
import { firstMet, type Lean } from '../solidGeometry';
import { solidsIn } from '../solids';

/** How high over his feet somebody looses a shot, and is aimed at: his chest. The player's own shots leave his hands
 *  (combat/projectiles.ts's muzzleHeight). */
export const GROUND_LOS_Y = 1.2;

/** How far along the straight way from one spot to another, 0 to 1, something in `region` (null: home) first stands in
 *  it. Null when the way is clear. */
export function firstInTheWay(
  fromX: number, fromY: number, fromZ: number,
  toX: number, toY: number, toZ: number,
  region: string | null = null, lean?: Lean,
): number | null {
  const first = Math.min(
    groundOnTheWay(region, fromX, fromY, fromZ, toX, toY, toZ) ?? Infinity,
    firstMet(solidsIn(region), fromX, fromY, fromZ, toX - fromX, toY - fromY, toZ - fromZ, lean),
  );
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

/** Whoever shoots from behind something that is no higher over their feet than this leans out past it, as a guard does
 *  between two merlons, if it is close before them (metres). Not so far that they saw the foot of the wall they stand on:
 *  whoever has come up close to it is safe from them there. */
const LEANS = { near: 1.3, over: 1.6 };

interface Feet { x: number; y: number; z: number }

/** Whether `one` who stands in `region` has a clear shot at `other`: chest to chest, from where their feet are. What `other`
 *  stands behind shelters them. */
export function inSight(one: Feet, other: Feet, region: string | null = null): boolean {
  return firstInTheWay(
    one.x, one.y + GROUND_LOS_Y, one.z, other.x, other.y + GROUND_LOS_Y, other.z, region,
    { near: LEANS.near, under: one.y + LEANS.over, feet: one.y },
  ) === null;
}
