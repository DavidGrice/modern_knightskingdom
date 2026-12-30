// The course of a joust: up one side of the rail and down the other, with the rail always at a rider's left hand, as it is ridden
// with a lance under the right arm. Whoever sets out from one end gallops past the rail, slows, turns round the far end of the
// course at a walk, and stands ready there for the next pass, where the other one set out from.
//
// Where a rider is follows from the time alone, so a joust goes the same way on a slow machine and on a fast one, and it is known
// beforehand at which moment the two meet. Everything is told from the middle of the rail: x to the east, z to the south.
//
// A leaf: numbers in, numbers out.
import { NORTH, SOUTH } from '../facing';

export type End = 'north' | 'south';
export const across = (end: End): End => (end === 'north' ? 'south' : 'north');

/** half the length of the straight, and how far from the rail one rides (metres) */
export const HALF = 17, ASIDE = 0.95;
/** once along the straight and round its far end */
export const PASS = 2 * HALF + Math.PI * ASIDE;

export interface Mounted { x: number; z: number; yaw: number }

/** where somebody is, and which way their horse goes, who set out from `end` and has ridden so far */
export function onCourse(end: End, far: number): Mounted {
  const round = Math.min(Math.PI, Math.max(0, far - 2 * HALF) / ASIDE), side = end === 'north' ? 1 : -1;
  const x = -ASIDE * Math.cos(round), z = Math.min(far, 2 * HALF) - HALF + ASIDE * Math.sin(round);
  return { x: x * side, z: z * side, yaw: (side > 0 ? SOUTH : NORTH) + round };
}

/** how fast a horse gathers speed and loses it (metres a second, in a second), and how fast it goes round the end */
const GAINS = 4.5, LOSES = 5, ROUND = 2.4;

/** the stretches of a pass at a gallop of `top` metres a second: from when, from where, how fast to begin with, and what is gained */
function stretches(top: number) {
  const gained = top ** 2 / (2 * GAINS), lost = (top ** 2 - ROUND ** 2) / (2 * LOSES), flat = 2 * HALF - gained - lost;
  const slows = top / GAINS + flat / top, turns = slows + (top - ROUND) / LOSES;
  return [
    { from: 0, at: 0, speed: 0, gains: GAINS },
    { from: top / GAINS, at: gained, speed: top, gains: 0 },
    { from: slows, at: gained + flat, speed: top, gains: -LOSES },
    { from: turns, at: 2 * HALF, speed: ROUND, gains: 0 },
  ];
}

/** how far a rider has come, so many seconds after the signal */
export function ridden(seconds: number, top: number): number {
  const { from, at, speed, gains } = stretches(top).findLast((s) => seconds >= s.from) ?? { from: 0, at: 0, speed: 0, gains: 0 }, t = Math.max(0, seconds - from);
  return Math.min(PASS, at + speed * t + (gains * t ** 2) / 2);
}
/** ...and how fast they go then */
export const paceAt = (seconds: number, top: number): number => (ridden(seconds + 0.05, top) - ridden(seconds - 0.05, top)) / 0.1;

/** how long a pass takes, until whoever rides it stands ready at the far end */
export const passTakes = (top: number): number => {
  const last = stretches(top)[3];
  return last.from + (PASS - last.at) / ROUND;
};

/** The lances reach so far: the two strike when there is no more than this between them along the rail (metres). */
export const REACH = 3;

/** the moment at which two riders strike, who gallop so fast (seconds after the signal) */
export function meetAt(top: number, other: number): number {
  let early = 0, late = passTakes(Math.max(top, other));
  for (let i = 0; i < 40; i++) {
    const t = (early + late) / 2;
    if (2 * HALF - ridden(t, top) - ridden(t, other) > REACH) early = t;
    else late = t;
  }
  return late;
}
