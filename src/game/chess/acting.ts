// How the pieces of the living chessboard act. What happens there is written down as one would tell it, one thing after another:
// he walks there, they fight, he falls, he gets up and leaves. Such an act is a generator that is handed the seconds of every
// frame, waits with `yield`, and has others within it with `yield*`.
import { wrapAngle } from '@/lib/math';
import { UNDER_THE_SEAT } from '@/lib/rig/stances';
import { heldSwing, runClip, swingSeconds, walkClip, attackClip, type Arms } from '../combat/fightClips';
import { knockPlay, KNOCK_FALL_S, BLAST_ARC, standUp } from '../combat/knockdown';
import { yawTo } from '../facing';
import { METRES } from '../gardens/plan';
import type { Dress } from './people';
import { floorAt, type Spot } from './squares';

export type Act = Generator<void, void, number>;

/** what somebody's figure plays (RiggedFigure.tsx); each time they begin something it is another one of these, with a number of
 *  its own */
export interface Play { clip: string; loop: boolean; timeScale: number; from: number; cue: number }

/** what they play besides walking, running and striking, which goes by what they have in hand */
export const CLIPS = {
  rests: 'anim_r_restpose', falls: 'anim_g_fallbackward', flies: 'anim_g_flyingbackward', getsUp: standUp('backward', 1).clip,
  bows: 'anim_r_acknowledge', waves: 'anim_r_regalwave', cheers: 'anim_r_congratulate', isGlad: 'anim_c_pleased', jumps: 'anim_c_surprisejump',
  startles: 'anim_c_surprisestartle', wonders: 'anim_c_confused', looksUp: 'anim_c_attention', looksLeft: 'anim_r_lookleft',
  looksRight: 'anim_r_lookright', thinks: 'anim_c_think',
} as const;
/** the frame of a fall in which somebody lies there */
const LIES = 45;

/** what somebody fights with who is dressed so: a lance is thrust as a spear is */
const armsOf = ({ arms: { weapon, shield } }: Dress): Arms => ({ weapon: weapon === 'lance' ? 'spear' : weapon, shield });
/** all that somebody dressed so may ever play, to have it ready */
export const clipsOf = (dress: Dress): string[] => [...Object.values(CLIPS), ...[attackClip, walkClip, runClip].map((clip) => clip(armsOf(dress)))];

/** One of the thirty-two, as they are at this moment. */
export class Actor {
  yaw: number;
  /** how high the ground is under them, and how far they are above it (metres) */
  floor: number;
  up = 0;
  /** how far they lean back, as a horse that rears, and to the side, as a tower that totters (radians) */
  back = 0;
  aside = 0;
  /** how fast they are going (metres a second) */
  going = 0;
  /** they sit on the ground and sleep; a rider in the saddle, and whoever has a tower in that */
  asleep = false;
  play: Play = { clip: CLIPS.rests, loop: true, timeScale: 1, from: 0, cue: 0 };
  x: number;
  z: number;
  /** how long they have let others go first (seconds), and for how long they have had enough of that */
  waited = 0;
  insists = 0;
  /** for how long the player has stood in their way (seconds); and whether he stands on the very spot they are to come to, which
   *  there is no way round */
  held = 0;
  isBarred = false;

  constructor(readonly who: string, public dress: Dress, at: Spot, yaw: number) {
    [this.x, this.z, this.yaw, this.floor] = [at.x, at.z, yaw, floorAt(at)];
  }

  /** how much room they take, to every side (metres) */
  get room(): number { return this.dress.horse ? 1.2 : this.dress.tower ? 1.1 : 0.5; }
  /** the clip of a blow of theirs */
  get blow(): string { return attackClip(armsOf(this.dress)); }

  begin(clip: string, how: Partial<Omit<Play, 'clip' | 'cue'>> = {}): void {
    this.play = { loop: false, timeScale: 1, from: 0, ...how, clip, cue: this.play.cue + 1 };
  }
  rest(): void {
    this.going = 0;
    if (this.play.clip !== CLIPS.rests) this.begin(CLIPS.rests, { loop: true });
  }
  /** on their way, at a pace. (A rider does whatever they do while their horse goes.) */
  goAt(pace: number): void {
    this.going = pace;
    if (this.dress.horse) return;
    const isRunning = pace > RUN_FROM, clip = isRunning ? runClip(armsOf(this.dress)) : walkClip(armsOf(this.dress));
    if (this.play.clip !== clip) this.begin(clip, { loop: true, timeScale: Math.min(1.5, pace / (isRunning ? 3.2 : 1.3)) });
  }
  stops(): void { if (this.dress.horse) this.going = 0; else this.rest(); }
  /** nothing keeps them any more from where they go */
  isFree(): void { [this.held, this.isBarred] = [0, false]; }
  /** how far they sink when they sit down to sleep (metres) */
  get sinks(): number { return this.dress.horse || this.dress.tower ? 0 : UNDER_THE_SEAT; }
}

/** whoever sees all of the board */
export interface Stage {
  /** whether somebody who goes along (nx, nz), or wants to come down at `to`, has to wait for whoever is in the way */
  isHeldUp(a: Actor, nx: number, nz: number, dt: number, to?: Spot): boolean;
  /** the way round the player for whoever goes from where they are towards `to`; null if it is there that he stands */
  roundThePlayer(a: Actor, to: Spot): Spot[] | null;
}

/** how fast they go: at their leisure, in a hurry, on a horse, and the pace from which on one runs (metres a second) */
export const WALK = 1.9, HURRY = 3.2, RIDE = 4, CHARGE = 6.5;
const RUN_FROM = 2.4;
/** how fast they turn (radians a second), and how far from where they are to look they may be and set out all the same: a horse and
 *  a tower take their time */
const TURN = { rate: 7, most: 1 }, TURN_BIG = { rate: 3.2, most: 0.35 };
/** a tower is carried so high over the ground (metres), and is lifted and set down as fast as this (metres a second) */
const CARRIED = 2 * METRES.plate, LIFTS = 0.9;
/** whoever has to wait stands still at once, but falls out of step only after so long; and goes round a player who has not made
 *  way in so long (seconds) */
const OUT_OF_STEP = 0.3, PATIENT = 3.5;

export function* wait(seconds: number): Act { while (seconds > 0) seconds -= yield; }
/** all of them at once, until the last is done */
export function* together(...acts: Act[]): Act {
  let going = acts.filter((act) => !act.next().done);
  while (going.length) {
    const dt = yield;
    going = going.filter((act) => !act.next(dt).done);
  }
}
export function* after(seconds: number, act: Act): Act { yield* wait(seconds); yield* act; }

/** one frame of turning to look along `yaw`; how far they still are from it */
function turnBy(a: Actor, yaw: number, dt: number): number {
  const off = wrapAngle(yaw - a.yaw), { rate } = a.dress.horse || a.dress.tower ? TURN_BIG : TURN, by = Math.sign(off) * Math.min(Math.abs(off), rate * dt);
  a.yaw += by;
  return Math.abs(off - by);
}
/** they turn to look along `yaw`... */
export function* turns(a: Actor, yaw: number): Act { while (turnBy(a, yaw, yield) > 0.01); }
/** ...or at somebody */
export const facesTo = (a: Actor, at: Spot): Act => turns(a, yawTo(a, at));

/** They go from spot to spot, and stand there. */
export function* walks(a: Actor, way: readonly Spot[], pace: number, stage: Stage): Act {
  const { most } = a.dress.horse || a.dress.tower ? TURN_BIG : TURN, ahead = [...way];
  let round: Spot[] = [], still = 0;
  while (ahead.length) {
    const to = round[0] ?? ahead[0], left = Math.hypot(to.x - a.x, to.z - a.z);
    if (left <= 1e-3) { (round.length ? round : ahead).shift(); continue; }
    const dt = yield, [nx, nz] = [(to.x - a.x) / left, (to.z - a.z) / left];
    const isLifted = !a.dress.tower || (a.up = Math.min(CARRIED, a.up + LIFTS * dt)) >= CARRIED;
    if (left > 0.05 && turnBy(a, Math.atan2(-nx, -nz), dt) > most) { a.going = 0; continue; }
    if (!isLifted) continue;
    if (!stage.isHeldUp(a, nx, nz, dt)) {
      const far = Math.min(left, pace * dt);
      a.x += nx * far;
      a.z += nz * far;
      a.goAt(pace);
      a.isFree();
      still = 0;
      continue;
    }
    if ((still += dt) > OUT_OF_STEP) a.stops(); else a.going = 0;
    if (a.held < PATIENT) continue;
    const by = stage.roundThePlayer(a, ahead[0]);
    // (he may stand at a corner of their way, and that they cut; but not where it ends)
    if (!by && ahead.length < 2) { a.isBarred = true; continue; }
    if (!by) ahead.shift();
    round = by ?? [];
    a.isFree();
  }
  a.waited = 0;
  a.isFree();
  a.stops();
  if (a.dress.tower) while (a.up > 0) a.up = Math.max(0, a.up - LIFTS * (yield));
}

/** a clip of theirs, for so many seconds, and at rest again: if they have not begun something else meanwhile */
export function* does(a: Actor, clip: string, seconds: number, how: { from?: number; timeScale?: number } = {}): Act {
  a.begin(clip, how);
  const { cue } = a.play;
  yield* wait(seconds);
  if (a.play.cue === cue) a.rest();
}

/** a blow, or a shot: `hits` as it lands or is loosed */
export function* strikes(a: Actor, seconds: number, hits: () => void): Act {
  const swing = heldSwing(a.blow, seconds);
  a.begin(swing.clip, { timeScale: swing.timeScale });
  yield* wait(swing.hit);
  hits();
  yield* wait(swingSeconds(swing) - swing.hit);
  a.rest();
}
/** ...and after how long that is */
export const hitsAfter = (a: Actor, seconds: number): number => heldSwing(a.blow, seconds).hit;

const FALL = knockPlay(CLIPS.falls)!, FLIGHT = knockPlay(CLIPS.flies)!;
/** Struck down: they fall on their back and come to lie at `to`, or fly there through the air. `lands` as they touch the ground. */
export function* falls(a: Actor, to: Spot, isThrown: boolean, lands: () => void): Act {
  const { x, z } = a;
  a.going = 0;
  if (isThrown) a.begin(CLIPS.flies, FLIGHT); else a.begin(CLIPS.falls, FALL);
  for (let t = 0; t < 1;) {
    t = Math.min(1, t + (yield) / KNOCK_FALL_S);
    a.x = x + (to.x - x) * t;
    a.z = z + (to.z - z) * t;
    if (isThrown) a.up = 4 * BLAST_ARC * t * (1 - t);
  }
  a.up = 0;
  if (isThrown) a.begin(CLIPS.falls, { from: LIES });
  lands();
}
/** ...and get up again */
export function* getsUp(a: Actor, seconds = 1.5): Act {
  const { clip, from, timeScale } = standUp('backward', seconds);
  a.begin(clip, { from, timeScale });
  yield* wait(seconds);
  a.rest();
}

/** They leap from where they are to `to`, horse and all, so high in the middle of it. */
export function* leaps(a: Actor, to: Spot, high: number, seconds: number): Act {
  const { x, z } = a;
  a.goAt(CHARGE);
  for (let t = 0; t < 1;) {
    t = Math.min(1, t + (yield) / seconds);
    a.x = x + (to.x - x) * t;
    a.z = z + (to.z - z) * t;
    a.up = 4 * high * t * (1 - t);
    // it goes up nose first, and comes down on its forelegs
    a.back = 0.35 * Math.cos(Math.PI * t);
  }
  [a.up, a.back] = [0, 0];
  a.stops();
}
/** A horse rears. */
export function* rears(a: Actor): Act {
  for (let t = 0; t < 1;) { t = Math.min(1, t + (yield) / 1.4); a.back = 0.55 * Math.sin(Math.PI * t) ** 0.7; }
  a.back = 0;
}
/** A tower totters, and does not fall. */
export function* totters(a: Actor): Act {
  for (let t = 0; t < 1;) { t = Math.min(1, t + (yield) / 1.6); a.aside = 0.16 * Math.sin(t * 6 * Math.PI) * (1 - t); }
  a.aside = 0;
}

/** They sit down on their square and sleep... */
export function* goesToSleep(a: Actor): Act {
  a.rest();
  yield* rises(a, -a.sinks / 2);
  a.asleep = true;
  yield* rises(a, -a.sinks);
}
/** ...and wake up. */
export function* wakesUp(a: Actor): Act {
  yield* rises(a, -a.sinks / 2);
  a.asleep = false;
  yield* rises(a, 0);
  yield* does(a, CLIPS.looksUp, 5);
}
function* rises(a: Actor, to: number): Act {
  const by = Math.sign(to - a.up) * 0.45;
  while (by && (to - a.up) * by > 0) a.up += by * (yield);
  a.up = to;
}
