// A journey by road, from the moment one sets out until one is there: some steps of the way as they are ridden, then it goes dark, the
// hours of the ride go by, and the last of the way is ridden again. Only a moment of it is seen, but it is the real road, and the day has
// moved on by as long as the whole of it takes.
//
// What moves the player on it is here (PlayerController.tsx asks for it in every frame, in place of their own steps), and how dark it is
// (components/hud/JourneyVeil.tsx). Whether one can set out, and by what, is setOut.ts's.
import { calm } from '@/lib/calm';
import { rollDay } from '../dayRollover';
import { worldEnv } from '../env';
import { alongLine } from '../realm/lines';
import { lengthOfRoute, type Point } from '../realm/routes';
import { onKnockOut } from '../knockOutHooks';
import { onSessionReset } from '../store/sessionHooks';

export interface Journey {
  by: 'ride' | 'cart';
  /** the way, and how much of it they go: all, unless somebody stops them (metres) */
  way: readonly Point[];
  /** how far off it they are as they set out (metres) */
  off?: number;
  goes: number;
  /** how long all of that takes (seconds of the game's day) */
  takes: number;
  /** puts them down so many metres on, in whatever place that is. False: they are somewhere else, off the road */
  arrive: (s: number) => boolean;
  /** called once they have come to a halt */
  then?: () => void;
}
interface Now extends Journey { /** seconds since they set out, or have come */ at: number; isThere: boolean; /** whether one sees them ride away, and come */ goesSeen: boolean; comesSeen: boolean }
let now: Now | null = null;
export const journeyNow = (): Now | null => now;

/** how long one sees them go, at first and at last (seconds), how long it takes to go dark, and that alone for whoever wants less movement
 *  on the screen, or sits on a cart */
const SEEN = 2.8, DARK = 0.5;
/** how fast they ride away at the most (metres a second), and how soon they are that fast (seconds) */
const FAST = 17, SOON = 1.6;
/** whoever is farther than this from the road (metres), behind a house as like as not, is not seen to ride there */
const BY_THE_WAY = 8;
/** how far they ride in `t` seconds from a stand */
const ridden = (t: number): number => (t < SOON ? (FAST * t * t) / (2 * SOON) : FAST * (t - SOON / 2));

export function beginJourney(journey: Journey): void {
  const seen = journey.by === 'ride' && !calm() && journey.goes > 2.5 * ridden(SEEN);
  now = { ...journey, at: 0, isThere: false, goesSeen: seen && (journey.off ?? 0) < BY_THE_WAY, comesSeen: seen };
}
/** how long the part that they are in lasts */
const lasts = (on: Now): number => ((on.isThere ? on.comesSeen : on.goesSeen) ? SEEN : DARK);

/** how dark it is before the player's eyes: 0 to 1 */
export function veil(): number {
  if (!now) return 0;
  const t = now.isThere ? now.at : lasts(now) - now.at;
  return Math.max(0, Math.min(1, 1 - t / DARK));
}

/** The day goes on by so many seconds at once. */
export function passTime(seconds: number): void {
  const time = worldEnv.time + seconds / worldEnv.dayLength;
  for (let over = Math.floor(time); over > 0; over--) rollDay();
  worldEnv.time = time % 1;
}

/** `dt` seconds on: where they are on the way now, and which way that goes, or null while they are where they were put. */
export function stepJourney(dt: number): { x: number; z: number; dx: number; dz: number } | null {
  if (!now) return null;
  const on = now;
  on.at += dt;
  if (!on.isThere && on.at >= lasts(on)) {
    Object.assign(on, { isThere: true, at: 0 });
    passTime(on.takes);
    on.comesSeen = on.arrive(on.goes - (on.comesSeen ? ridden(SEEN) : 0)) && on.comesSeen;
  } else if (on.isThere && on.at >= lasts(on)) {
    now = null;
    on.then?.();
    return null;
  }
  if (on.isThere) return on.comesSeen ? alongLine(on.way, on.goes - ridden(SEEN - on.at)) : null;
  return on.goesSeen ? alongLine(on.way, ridden(on.at)) : null;
}

export const longWay = lengthOfRoute;
export function endJourney(): void { now = null; }
onSessionReset(endJourney);
onKnockOut(endJourney);
