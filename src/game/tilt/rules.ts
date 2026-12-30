// The rules of a joust, without a figure or a horse: three passes; what a lance does that lands here or there; and who has won.
// Whoever plays it out (lists.ts) says how much time has gone by, where the player's lance points and whether they have their
// shield up, and hands in the dice.
//
// A leaf: the game is not in here.
import { across, meetAt, passTakes, type End } from './course';

export const PASSES = 3;
/** the two stand ready so long before the signal (seconds) */
export const READY = 3.2;
/** ...and it goes on so long after somebody has fallen */
const ON_THE_GROUND = 4;

/** What a lance does: it misses, it breaks on his shield, it lands on his chest, or so squarely on it that he falls. */
export type Hit = 'miss' | 'shield' | 'chest' | 'square';
export const POINTS: Readonly<Record<Hit, number>> = { miss: 0, shield: 1, chest: 2, square: 2 };

/** how well somebody aims: of so many blows this is the share that hits anything, the chest or better, and squarely */
export interface Skill { hits: number; chest: number; square: number }

/** A blow at the player, by a dice roll from 0 to 1. A shield that is up takes what would have gone to the chest, and nobody
 *  falls behind one. */
export function blowBy({ hits, chest, square }: Skill, roll: number, shielded: boolean): Hit {
  if (roll >= hits) return 'miss';
  if (roll >= chest) return 'shield';
  if (roll >= square) return shielded ? 'shield' : 'chest';
  return shielded ? 'chest' : 'square';
}

/** Where a lance lands: from the middle of his chest so far to the right, as whoever strikes sees it, and up (metres). */
export interface Landed { right: number; up: number }

/** The chest is as wide and as high as this; his shield is before his left arm, and so to the right of it for whoever rides
 *  at him. Both are a little larger than they look: the two go by each other in a moment. */
const CHEST = { wide: 0.34, high: 0.36 }, SQUARE = 0.13, SHIELD = { right: 0.55, up: -0.05, wide: 0.36, high: 0.5 };

export function hitAt({ right, up }: Landed): Hit {
  if (Math.hypot(right, up) < SQUARE) return 'square';
  if (Math.abs(right) < CHEST.wide && Math.abs(up) < CHEST.high) return 'chest';
  if (Math.abs(right - SHIELD.right) < SHIELD.wide && Math.abs(up - SHIELD.up) < SHIELD.high) return 'shield';
  return 'miss';
}

interface Point { x: number; y: number; z: number }
/** Where a lance lands that points along `yaw` and `pitch` from the eyes at `eye`, at a man whose chest is at `chest`. */
export function landsAt(eye: Point, { yaw, pitch }: { yaw: number; pitch: number }, chest: Point): Landed {
  const dx = chest.x - eye.x, dy = chest.y - eye.y, dz = chest.z - eye.z, flat = Math.hypot(dx, dz), far = Math.hypot(flat, dy);
  // (the way it points, told by the line to his chest: along that, to the right of it, and up)
  const px = -Math.sin(yaw) * Math.cos(pitch), py = Math.sin(pitch), pz = -Math.cos(yaw) * Math.cos(pitch);
  const along = (px * dx + py * dy + pz * dz) / far;
  if (along < 0.2) return { right: Infinity, up: Infinity };
  const right = (pz * dx - px * dz) / flat, up = (py * flat - (dy * (px * dx + pz * dz)) / flat) / far;
  return { right: (right / along) * far, up: (up / along) * far };
}

/** How a lance wanders with the horse under it (radians), so many seconds into a pass: slowly and widely, and less far but
 *  quicker with every stride. No two passes are alike, by `seed`. (The slow ones do about half a wave until the two meet: then a
 *  lance that nobody steers is somewhere else by that time. One whole wave, and it would be back where it began.) */
export function wander(t: number, seed: number): { yaw: number; pitch: number } {
  const wave = (rate: number, n: number) => Math.sin(rate * t + seed * n);
  return { yaw: 0.13 * wave(1.4, 7.3) + 0.08 * wave(3.3, 3.7), pitch: 0.085 * wave(1.2, 5.9) + 0.04 * wave(4.3, 1.3) };
}
/** behind a raised shield it wanders so many times as far */
export const UNSTEADY = 1.5;

export interface Tilt {
  /** how fast the player's horse gallops, and the other's (metres a second), and how well he aims */
  readonly tops: readonly [mine: number, his: number];
  readonly skill: Skill;
  part: 'ready' | 'rides' | 'over';
  /** seconds into it */
  at: number;
  /** which pass it is, from 1, and which end the player rides it from */
  pass: number;
  from: End;
  points: { mine: number; his: number };
  /** what came of this pass, once the two have met */
  met: { mine: Hit; his: Hit } | null;
  /** another for every pass */
  seed: number;
}

export const newTilt = (tops: Tilt['tops'], skill: Skill, seed: number): Tilt => (
  { tops, skill, part: 'ready', at: 0, pass: 1, from: 'north', points: { mine: 0, his: 0 }, met: null, seed }
);

export const isDown = (hit: Hit | undefined): boolean => hit === 'square';
/** who is off his horse */
export const fallen = ({ met }: Tilt): { mine: boolean; his: boolean } => ({ mine: isDown(met?.his), his: isDown(met?.mine) });

/** whether nothing more can change: somebody has fallen, or the two have met for the last time */
export const isDecided = (tilt: Tilt): boolean => !!tilt.met && (tilt.pass === PASSES || Object.values(fallen(tilt)).includes(true));

export type Outcome = 'won' | 'lost' | 'even';
/** Whoever is still in the saddle has won, else whoever has more points. */
export function outcome(tilt: Tilt): Outcome {
  const { mine, his } = fallen(tilt), { points } = tilt;
  if (mine !== his) return mine ? 'lost' : 'won';
  return points.mine === points.his ? 'even' : points.mine > points.his ? 'won' : 'lost';
}

/** What has just happened: the signal to ride, the two met, the next pass is made ready, or it is all over. */
export type Signal = 'rides' | 'met' | 'again' | 'over';

/** The time moves on by `dt`. `lance`: where the player's lance lands, asked in the very moment the two meet, that is after so
 *  much of this `dt` (0 to 1). */
export function moveOn(tilt: Tilt, dt: number, how: { lance: (share: number) => Landed; shielded: boolean; roll: () => number }): Signal | null {
  if (tilt.part === 'over') return null;
  const before = tilt.at, meets = meetAt(...tilt.tops);
  tilt.at += dt;
  if (tilt.part === 'ready') {
    if (tilt.at < READY) return null;
    Object.assign(tilt, { part: 'rides', at: tilt.at - READY });
    return 'rides';
  }
  if (!tilt.met) {
    if (tilt.at < meets) return null;
    const mine = hitAt(how.lance(dt > 0 ? Math.min(1, Math.max(0, (meets - before) / dt)) : 1)), his = blowBy(tilt.skill, how.roll(), how.shielded);
    tilt.met = { mine, his };
    tilt.points.mine += POINTS[mine];
    tilt.points.his += POINTS[his];
    return 'met';
  }
  const { mine, his } = fallen(tilt);
  if (tilt.at < (mine || his ? meets + ON_THE_GROUND : Math.max(...tilt.tops.map(passTakes)))) return null;
  if (isDecided(tilt)) {
    tilt.part = 'over';
    return 'over';
  }
  Object.assign(tilt, { part: 'ready', at: 0, pass: tilt.pass + 1, from: across(tilt.from), met: null, seed: tilt.seed + 1.618 });
  return 'again';
}
