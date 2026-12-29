// Whoever is on the road now, and how they walk, stand and wave. Each keeps their own place, which changes on every frame;
// that they are there at all is in a small store of its own (onTheRoad.ts), as the foes are. Nobody here is an
// Agent: they are strangers passing through, and none of them is saved.
import { wrapAngle } from '@/lib/math';
import { teamPose, towTeam } from '../data/merchantTeam';
import { keepWatch, yawTo } from '../facing';
import { getNavGridOrNull, navBlocked, navSteer } from '../navgrid';
import { STEP_UP } from '../playerPhysics/body';
import { overGround, playerState } from '../playerState';
import { useRoad } from './onTheRoad';
import type { Doing, Folk, Spot, Thing } from './types';

export { useRoad };

/** whom the player is talking to, here or at home (villageTalk.ts): they stand and look at them, whatever they were at */
export const inTalk = { with: null as string | null };

type Newcomer = Pick<Folk, 'name' | 'what' | 'look'> & Partial<Pick<Folk, 'arms' | 'held'>>;

let seq = 0;

export function addFolk(who: Newcomer, at: Spot, region: string | null, yaw = yawTo(at, playerState), doing: Doing = { do: 'stand' }): Folk {
  const f: Folk = { ...who, id: `road${seq++}`, x: at.x, z: at.z, region, yaw, post: yaw, turning: false, visited: false, going: 0, doing };
  useRoad.setState((s) => ({ folk: [...s.folk, f] }));
  return f;
}
export const removeFolk = (gone: readonly Folk[]): void => {
  for (const f of gone) f.going = 0; // (whatever they drew after them stands still)
  if (gone.length) useRoad.setState((s) => ({ folk: s.folk.filter((f) => !gone.includes(f)) }));
};

export function addThing(thing: Omit<Thing, 'id'>): Thing {
  const t: Thing = { ...thing, id: `road${seq++}` };
  useRoad.setState((s) => ({ things: [...s.things, t] }));
  return t;
}
export const removeThings = (gone: readonly Thing[]): void => {
  if (gone.length) useRoad.setState((s) => ({ things: s.things.filter((t) => !gone.includes(t)) }));
};

/** they stand from now on where they are, looking the way they look or along `post` */
export function stand(f: Folk, how: { clip?: string; heedless?: boolean; post?: number } = {}): void {
  f.post = how.post ?? f.yaw;
  f.doing = { do: 'stand', clip: how.clip, heedless: how.heedless };
}
/** they go from spot to spot */
export function go(f: Folk, to: readonly Spot[], pace: number, then?: () => void): void {
  f.nav = undefined;
  f.doing = { do: 'go', to: [...to], pace, left: Infinity, then };
}
/** they come up to the player, until they are `reach` apart; after `patience` seconds they give it up */
export function comeUp(f: Folk, pace: number, reach: number, patience: number, then: () => void, tired: () => void): void {
  f.nav = undefined;
  f.doing = { do: 'come', pace, reach, left: patience, then, tired };
}
/** they run, straight away from the player, for as long as they are there */
export function flee(f: Folk, pace: number): void {
  const dx = f.x - playerState.x, dz = f.z - playerState.z, off = Math.hypot(dx, dz) || 1;
  go(f, [{ x: f.x + (dx / off) * AWAY, z: f.z + (dz / off) * AWAY }], pace, () => flee(f, pace));
}
/** a gesture, made once: whoever is walking stops for it */
export function gesture(f: Folk, clip: string, seconds: number, how: { from?: number; timeScale?: number } = {}): void {
  f.gesture = { ...how, clip, left: seconds, n: (f.gesture?.n ?? 0) + 1 };
}

/** near enough to a spot to make for the next (metres) */
const THERE = 0.9;
/** the time they give themselves for a stretch: so many times what it takes in a straight line, and some seconds */
const DETOURS = 2.5, GRACE = 8;
const TURN_RATE = 5;
/** whoever would get no more than this part of the way they are to go stands still */
const EDGES = 0.25;
/** so far they run before they look where the player is by now */
const AWAY = 80;

/** whether somebody could be at (x, z): inside a wall nobody walks on */
export const isOpen = (region: string | null, x: number, z: number): boolean => {
  if (region === null) return !navBlocked(x, z);
  const grid = getNavGridOrNull(region);
  return !grid?.inBounds(x, z) || grid.isWalkable(x, z);
};

/** Whether the player is up in a castle of another world, or on its bridge. Nobody of the road can come to him there: they know but
 *  one floor, the ground, and would end up under his feet. */
export const isAbove = (region: string | null): boolean => region !== null && overGround() > STEP_UP;

/** one step towards a spot; how far off it is */
function step(f: Folk, to: Spot, pace: number, dt: number): number {
  const { nx, nz, dist } = navSteer(f, to.x, to.z, dt);
  const far = Math.min(pace * dt, dist), ahead = { x: f.x + nx * far, z: f.z + nz * far };
  // (at the corner of a house they go along its wall, or would stand there for good: until they are abreast of where they want to
  // be, and no farther)
  const along = (n: number) => Math.sign(n) * Math.min(far, Math.abs(n) * dist);
  const goes = isOpen(f.region, f.x, f.z)
    ? [ahead, { x: f.x + along(nx), z: f.z }, { x: f.x, z: f.z + along(nz) }].find((at) => isOpen(f.region, at.x, at.z)) : ahead;
  if (goes && Math.hypot(goes.x - f.x, goes.z - f.z) > far * EDGES) { f.x = goes.x; f.z = goes.z; f.going = pace; }
  if (nx || nz) f.yaw += wrapAngle(Math.atan2(-nx, -nz) - f.yaw) * Math.min(1, dt * TURN_RATE);
  return dist;
}

/** How fast somebody goes who has to follow the player, `far` behind him and at `pace` until now: they let him get a little
 *  ahead before they set out, and do not stop before they have caught up, or they would do both on every other step. */
function followPace(far: number, pace: number): number {
  if (far < 2.2) return 0;
  if (far > 7) return 6;
  return pace > 0 ? Math.min(pace, far > 4 ? 6 : 4.2) : far > 3.2 ? 4.2 : 0;
}

const watchPlayer = (f: Folk, dt: number) => keepWatch(f, { x: f.x, z: f.z, yaw: f.post }, playerState, dt);

/** One frame of somebody on the road. */
export function stepFolk(f: Folk, dt: number): void {
  f.going = 0;
  if (f.gesture && (f.gesture.left -= dt) <= 0) f.gesture = undefined;
  const d = f.doing;
  if (f.gesture || inTalk.with === f.id) {
    // (whoever is getting up to follow does it the way they lie)
    if (inTalk.with === f.id || !(d.do === 'follow' || (d.do === 'stand' && d.heedless))) watchPlayer(f, dt);
    return;
  }
  if (d.do === 'stand') {
    if (!d.heedless) watchPlayer(f, dt);
    return;
  }
  if (d.do === 'come') {
    d.left -= dt;
    if (Math.hypot(playerState.x - f.x, playerState.z - f.z) <= d.reach) { stand(f); d.then(); }
    else if (d.left <= 0) { stand(f); d.tired(); }
    else step(f, playerState, d.pace, dt);
    return;
  }
  if (d.do === 'follow') {
    if (!isAbove(f.region)) d.to = { x: playerState.x, z: playerState.z };
    if (!d.to) return;
    d.pace = followPace(Math.hypot(d.to.x - f.x, d.to.z - f.z), d.pace);
    if (d.pace) step(f, d.to, d.pace, dt);
    return;
  }
  const next = d.to[0];
  if (d.left === Infinity && next) d.left = (Math.hypot(next.x - f.x, next.z - f.z) / d.pace) * DETOURS + GRACE;
  if (next && step(f, next, d.pace, dt) > THERE && (d.left -= dt) > 0) return;
  // there, or no way there: on to the next
  d.to.shift();
  d.left = Infinity;
  if (!d.to.length) { stand(f); d.then?.(); }
}

/** ...and of what is drawn after somebody */
export function stepThing(t: Thing): void {
  if (!t.team) return;
  const { of, hooves } = t.team;
  towTeam(hooves, of.x, of.z);
  Object.assign(t, teamPose(hooves));
}
