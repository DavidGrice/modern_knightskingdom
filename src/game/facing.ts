// Which way somebody looks. One convention for everybody, the player's own: a yaw is the way he looks, 0 north (-z), and
// it grows to his left. Whoever has a yaw (the player, an enemy, an Agent, a resident at his post) has it in these terms.
//
// The models are made the other way about: a figure's face is on its +z side, so the group it is drawn in is turned half
// round from the way it looks (figureTurn). It has been left out three times over: the merchant stood with his back to
// his customers, the court to whoever walked up to them, and the squire followed his knight walking backwards.
//
// (Placed pieces, engines and set dressing are not figures: their turn is their model's, 0 pointing +z.)
//
// A leaf: numbers in, numbers out.
import { wrapAngle } from '@/lib/math';

export const NORTH = 0;
export const WEST = Math.PI / 2;
export const SOUTH = Math.PI;
export const EAST = -Math.PI / 2;

interface Spot { x: number; z: number }

/** the yaw of somebody at `from` who looks at `to` */
export const yawTo = (from: Spot, to: Spot): number => Math.atan2(from.x - to.x, from.z - to.z);

/** how far the group a figure is drawn in is turned (its rotation.y) for the figure to look along `yaw` */
export const figureTurn = (yaw: number): number => yaw + Math.PI;

/** how far apart two people stand who have something to say to each other (metres) */
const TALKING = 2.4;

/** where to stand to talk to somebody: before him, looking at him */
export function inFrontOf(who: Spot & { yaw: number }): Spot & { yaw: number } {
  return { x: who.x - Math.sin(who.yaw) * TALKING, z: who.z - Math.cos(who.yaw) * TALKING, yaw: who.yaw + Math.PI };
}

/** somebody at his post: the way he looks now, and what he is about */
export interface Watch { yaw: number; turning: boolean; visited: boolean }

export const atPost = (yaw: number): Watch => ({ yaw, turning: false, visited: false });

/** he turns to a visitor who comes this near, and back to his post when the visitor is this far off again (metres) */
const TURNS_TO = 5;
const TURNS_BACK = 7;
/** how far round him his visitor may walk before he turns after him: turning with every step, he would spin on his heel */
const LETS_STRAY = 0.6;
const TURN_RATE = 6;
/** this near the way he wants to look, he looks it */
const THERE = 0.02;

/** One frame of somebody at his post: he looks out from it (`post.yaw`) until `visitor` comes up to him, and then at his
 *  visitor for as long as he is by. No visitor: he keeps his eyes on whatever he is there to look at. */
export function keepWatch(w: Watch, post: Spot & { yaw: number }, visitor: Spot | null, dt: number): void {
  w.visited = !!visitor && Math.hypot(visitor.x - post.x, visitor.z - post.z) < (w.visited ? TURNS_BACK : TURNS_TO);
  const off = wrapAngle((w.visited ? yawTo(post, visitor!) : post.yaw) - w.yaw);
  if (Math.abs(off) > (w.visited ? LETS_STRAY : THERE)) w.turning = true;
  if (!w.turning) return;
  w.yaw += off * Math.min(1, dt * TURN_RATE);
  if (Math.abs(off) <= THERE) w.turning = false;
}
