// How everybody goes on their feet who is not the player: the villagers, the guards, the raiders, Tam, the merchant. They
// stand on what is under them, a step or a slab or the bare ground; and who fights is stopped by what is solid, which is the
// same to them as it is to the player (solids.ts, playerPhysics/collide.ts). Where to they go is their own affair.
import { inRoom } from './data/interiors';
import { groundYIn } from './ground';
import { WALK_HIGH, WALK_LOW } from './navgrid';
import { frameOf } from './playerPhysics/body';
import { pastWhatIsSolid } from './playerPhysics/collide';
import { FOOTING } from './playerPhysics/floor';
import { barredAt, topUnder, within, type Solid } from './solidGeometry';
import { solidsBy, solidsHere, solidsIn, standingSolids } from './solids';
import { useGameStore } from './store/gameStore';

/** somebody on their feet: where they are, and how far over the bare ground there (metres; absent: on it) */
export interface OnFoot { x: number; z: number; lift?: number }

/** They take up as much room as the player does, but that they need no more over their heads than the ways they are led by
 *  have (nav/grid.ts). */
const { r: AROUND, step: STEP } = frameOf(false);
/** how quickly they are up a step, or down it (the part of what is left of it that is gone in a second), and how fast
 *  they come down at the most (metres a second), for whom something was taken from under */
const EASE = 12, FALL = 8;
/** no difference anybody could see (metres) */
const HAIR = 1e-3;
/** farther than this nobody goes in one frame: they were set down where they are (metres); and what is close to where they
 *  are is all there is on a way that is no longer than that */
const SET_DOWN = 4, CLOSE = 1;

/** What is under somebody's feet, if they could step up on it from where they stand: how far over the bare ground it is. (Past
 *  the end of a bench they go with their feet on the ground, however close: types/world.ts's goneRound.) Who followed the player
 *  into a room stands on what is in that, such as the steps of a throne. */
function under(world: string | null, { x, z, lift = 0 }: OnFoot, ground: number): number {
  const top = (one: Solid) => topUnder([one], x, z, one.goneRound ? 0 : FOOTING, ground + lift + STEP) - ground;
  const st = useGameStore.getState(), isInside = world === null && !!st.interior && inRoom(st.interior, st.buildings, { x, z });
  return (isInside ? solidsHere(st) : solidsBy(world, x, z)).reduce((highest, one) => Math.max(highest, top(one)), 0);
}

/** The height of somebody's feet after another `dt` seconds where they are now: up a step, or down from one, not all at
 *  once; and up and down a hillside with it. */
export function footing(world: string | null, who: OnFoot, dt: number): number {
  const ground = groundYIn(world, who.x, who.z), was = who.lift ?? 0, to = under(world, who, ground);
  const by = Math.max((to - was) * Math.min(1, dt * EASE), -FALL * dt);
  who.lift = Math.abs(to - was - by) < HAIR ? to : was + by;
  return ground + who.lift;
}

/** The height of the feet of somebody who has stood at a spot all along. */
export const feetAt = (world: string | null, x: number, z: number): number => footing(world, { x, z }, 1);

/** Stops somebody who has gone from `from` to where they are now, `room` metres wide to every side: they are put where
 *  what is solid lets them come, sliding along it. Gives back whether it stopped them where they stand, or as good as:
 *  they are up against it, and get no farther this way. */
export function stopAtSolids(world: string | null, who: OnFoot, from: { x: number; z: number }, room = AROUND): boolean {
  const { x, z } = who, far = Math.hypot(x - from.x, z - from.z), start = far > SET_DOWN ? who : from;
  const feet = groundYIn(world, start.x, start.z) + (who.lift ?? 0);
  const at = pastWhatIsSolid({
    r: room, tall: WALK_HIGH, step: STEP, feet, from: feet,
    solids: far > CLOSE ? solidsIn(world) : solidsBy(world, x, z), rounds: standingSolids(world),
  }, { x: start.x, z: start.z, y: feet }, x, z);
  who.x = at.x;
  who.z = at.z;
  return far > HAIR && far <= SET_DOWN && Math.hypot(at.x - from.x, at.z - from.z) < far * HELD;
}
/** whoever gets less than this part of the way they would go is held up */
const HELD = 0.3;

/** How somebody gets on (seconds): for how long something has stopped them without a break (`now`); and since they came to about
 *  where they are (x and z), for how long they have tried to go on from there in all (`here`), however they went to and fro, and
 *  for how much of it something stopped them (`met`). */
export interface Held { now: number; here: number; met: number; x: number; z: number }
export const notHeld = (): Held => ({ now: 0, here: 0, met: 0, x: Infinity, z: Infinity });
/** about where they are is no farther than this (metres): nobody who gets on takes a second for it */
const ABOUT = 2;
/** Tells of `dt` seconds in which somebody came to where they are now: whether something stopped them, and whether they were
 *  on their way to somewhere. Gives back whether that is another place than where they were. */
export function tellHeld(held: Held, { x, z }: OnFoot, isStopped: boolean, isGoing: boolean, dt: number): boolean {
  const isElsewhere = !(Math.hypot(x - held.x, z - held.z) <= ABOUT);
  if (isElsewhere) Object.assign(held, { here: 0, met: 0, x, z });
  held.now = isStopped ? held.now + dt : 0;
  if (isStopped) held.met += dt;
  if (isStopped || isGoing) held.here += dt;
  return isElsewhere;
}
/** For how long they have got no farther. (Whoever goes to and fro may still find their way: that counts half.) */
export const heldFor = ({ now, met, here }: Held): number => Math.max(now, met, here / 2);

/** Whether nothing stands between somebody on the ground and a spot but what is on that spot: a bed that they are to lie by. */
export function isBy(world: string | null, { x, z }: OnFoot, spot: { x: number; z: number }): boolean {
  const dx = x - spot.x, dz = z - spot.z, ground = groundYIn(world, x, z);
  return barredAt(within(solidsIn(world), spot.x, spot.z, Math.hypot(dx, dz)), spot.x, spot.z, dx, dz, { r: 0, low: ground + WALK_LOW, high: ground + WALK_HIGH }) === Infinity;
}

/** Stops somebody who has gone from `from` to where they are now up on a wall, whose feet are at `y`: at what stands on it, as
 *  on the ground, and at its edge, along which they go on if they can. */
export function stopAtEdge(world: string | null, who: OnFoot, from: { x: number; z: number }, y: number, room = AROUND): void {
  who.lift = y - groundYIn(world, from.x, from.z);
  stopAtSolids(world, who, from, room);
  const holds = (x: number, z: number) => topUnder(solidsBy(world, x, z), x, z, 0, y + STEP) > y - STEP;
  if (holds(who.x, who.z) || !holds(from.x, from.z)) return;
  if (holds(who.x, from.z)) who.z = from.z;
  else {
    if (!holds(from.x, who.z)) who.z = from.z;
    who.x = from.x;
  }
}
