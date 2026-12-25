// Siege engines at work. Whoever works one says what it is aimed at; it comes round to that as fast as he can turn it, and
// when it points there it may let go. Its arm swings up and over and what lay on it flies off, from where the arm has it by
// then, in the way and at the pace of the arm, so that it comes down on the spot aimed at.
//
// All who work one do it by these rules: the player (playerPhysics/locomotion.ts), the homestead's own engines
// (emplacements.ts), the crews of a siege (strongholdSiege.ts), a Siege Engineer (enemyAi/siegeEngine.ts) and Cedric's war
// party (CedricSiege.tsx). How each engine is made is told in data/engines.ts; what its shot does where it lands is
// siege.ts's; and components/world/Engine.tsx draws it as it is here.
import { clamp, wrapAngle } from '@/lib/math';
import { exposeDebug } from '@/lib/debugHooks';
import { gameClock } from './clock';
import { standsAt } from './data/buildables';
import { engineOf, FLIGHTS, type Place, type Thrower } from './data/engines';
import { lookOf } from './data/fronts';
import { yawTo } from './facing';
import { onSessionReset } from './store/sessionHooks';
import type { PlacedBuilding } from './types';

export interface Spot { x: number; y: number; z: number }

/** Something thrown let go: when it was set off (ms of play), how far its arm swung until it flew (radians), and how long
 *  that took (seconds; none, if it flew off by itself) */
interface Loosed { readonly at: number; readonly swing: number; readonly seconds: number }

/** An engine that somebody works, or did until just now. (x, y, z): the middle of its foot */
export interface EngineAtWork extends Spot {
  readonly type: string;
  /** how many times as large as the catalogue has it */
  scale: number;
  /** the way its front looks (facing.ts) when nobody works it, and the way it does now */
  stands: number;
  yaw: number;
  /** how far each of its throwers is turned to the left of that by now */
  readonly ways: number[];
  /** what each of them let go last */
  readonly loosed: (Loosed | null)[];
  /** which of them is to let go next */
  next: number;
  /** when somebody last had a hand on it (ms of play) */
  tended: number;
}

/** an engine of `type` standing at `where`, its front looking along `stands` */
export function newEngine(type: string, where: Spot, stands: number, scale = 1): EngineAtWork {
  const { throwers } = engineOf(type)!;
  return {
    type, x: where.x, y: where.y, z: where.z, scale, stands, yaw: stands,
    ways: throwers.map(({ rest }) => rest), loosed: throwers.map(() => null), next: 0, tended: gameClock.now(),
  };
}

/** where `place` is, told from `from` along the way `look`, on an engine that stands at the height `foot` */
const spot = (from: { x: number; z: number }, foot: number, look: number, { ahead, left, up }: Place, scale: number): Spot => ({
  x: from.x - (Math.sin(look) * ahead + Math.cos(look) * left) * scale,
  y: foot + up * scale,
  z: from.z - (Math.cos(look) * ahead - Math.sin(look) * left) * scale,
});
/** where a place on an engine is, as that stands now */
export const spotOn = (e: EngineAtWork, place: Place): Spot => spot(e, e.y, e.yaw, place, e.scale);
/** where what turns a thrower has its axis */
const axisOf = (e: EngineAtWork, { pivot }: Thrower): Spot => spotOn(e, pivot);
/** how far to the left of its axis a thrower throws (metres): an arm that stands to one side there can only throw straight
 *  ahead, while a bolt from there goes to what is before the axis */
const aside = (e: EngineAtWork, { arm, load }: Thrower): number => (arm ? load.left * e.scale : 0);
/** the way a thrower has to look for what it throws to go to `aim` */
function lookTo(e: EngineAtWork, thrower: Thrower, aim: Spot): number {
  const axis = axisOf(e, thrower), far = Math.max(0.001, Math.hypot(aim.x - axis.x, aim.z - axis.z));
  return yawTo(axis, aim) - Math.asin(clamp(aside(e, thrower) / far, -1, 1));
}

/** as far off as an engine is aimed whose crew only says which way (metres from its middle, on level ground) */
export const REACH = 16.8;
/** how thick whatever is thrown is: so high over the ground its middle is when it strikes that */
export const SHOT_R = 0.18;
/** the spot REACH before an engine, for whoever looks along `yaw`: from where he is (`eye`), if he stands beside it */
export function spotAhead(e: Pick<EngineAtWork, 'x' | 'y' | 'z'>, yaw: number, eye: { x: number; z: number } = e): Spot {
  // (his line of sight as far as the circle of REACH round the engine)
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw), x = eye.x - e.x, z = eye.z - e.z, along = x * dx + z * dz;
  const far = Math.sqrt(Math.max(0, along * along + REACH * REACH - x * x - z * z)) - along;
  return { x: eye.x + dx * far, y: e.y + SHOT_R, z: eye.z + dz * far };
}

/** this near the way to its target an engine points at it (radians) */
const THERE = 0.005;
/** something at `from` turned towards `to`, which is so far `off`, by a step */
const turned = (from: number, to: number, off: number, step: number): number => (Math.abs(off) <= step ? to : from + Math.sign(off) * step);

/** whether an arm of it is swinging: then nobody turns it */
const swinging = (e: EngineAtWork): boolean => e.loosed.some((shot) => !!shot && gameClock.now() - shot.at < shot.seconds * 1000);

/** Has an engine worked for `dt` seconds by somebody who turns it at `pace` (radians a second): brought round to `aim`, or
 *  with none back to how it stands. Whether it points there now, and can let go. */
export function bring(e: EngineAtWork, aim: Spot | null, pace: number, dt: number): boolean {
  const { rolls, throwers } = engineOf(e.type)!, step = pace * dt;
  if (aim) e.tended = gameClock.now();
  if (swinging(e)) return false;
  if (rolls) {
    const thrower = throwers[e.next], to = !aim ? e.stands : thrower.turns ? yawTo(e, aim) : lookTo(e, thrower, aim);
    e.yaw = turned(e.yaw, to, wrapAngle(to - e.yaw), step);
  }
  /** how far each is still off its target; nothing, if that is where it cannot be turned to */
  const off = throwers.map((thrower, i): number | undefined => {
    const [right, left] = thrower.turns ?? [-Infinity, Infinity], way = aim && wrapAngle(lookTo(e, thrower, aim) - e.yaw);
    const goal = way === null ? undefined : [way, way + 2 * Math.PI, way - 2 * Math.PI].find((to) => to >= right && to <= left);
    if (thrower.turns) {
      const to = goal ?? thrower.rest, by = to - e.ways[i];
      // (one that cannot be turned all the way round is not turned through where it cannot go)
      e.ways[i] = turned(e.ways[i], to, Number.isFinite(left) ? by : wrapAngle(by), step);
    }
    return goal === undefined ? undefined : Math.abs(wrapAngle(goal - e.ways[i]));
  });
  const able = off.findIndex((_, i) => off[(e.next + i) % off.length] !== undefined);
  if (able < 0) return false;
  e.next = (e.next + able) % off.length;
  return off[e.next]! < THERE;
}

/** how fast a shot falls, m/s² */
const PULL = 12;
/** the least an arm swings (radians) */
const LEAST_SWING = 0.2;
/** seconds of play since something was let go */
const since = ({ at }: { at: number }): number => (gameClock.now() - at) / 1000;

/** How something gets from `from` to `to` through the air: so fast over the ground, unless it has to go higher than that
 *  to rise at the least it does (data/engines.ts). At what speed it starts, and how long it takes */
export function flightTo(from: Spot, to: Spot, { speed, lift }: { speed: number; lift: number }): { vel: Spot; seconds: number } {
  const x = to.x - from.x, y = to.y - from.y, z = to.z - from.z;
  const seconds = Math.max(0.05, Math.hypot(x, z) / speed, (lift + Math.sqrt(Math.max(0, lift * lift - 2 * PULL * y))) / PULL);
  return { vel: { x: x / seconds, y: y / seconds + (PULL * seconds) / 2, z: z / seconds }, seconds };
}

/** `dt` seconds of a flight: the same flight, however many frames it is cut into */
export function fly({ pos, vel }: { pos: Spot; vel: Spot }, dt: number): void {
  pos.x += vel.x * dt;
  pos.y += vel.y * dt - (PULL * dt * dt) / 2;
  pos.z += vel.z * dt;
  vel.y -= PULL * dt;
}

/** What an engine has let go. It flies off from `pos` once its arm has swung for `wait` seconds. */
export interface Shot {
  /** when it was let go (ms of play) */
  readonly at: number;
  readonly wait: number;
  /** how long it has been in the air by now (seconds): not at all, while its arm still has it */
  flown: number;
  /** how long it will have been, if nothing is in its way */
  readonly seconds: number;
  readonly pos: Spot;
  readonly vel: Spot;
  /** what it is: the load of the engine's `nth` thrower, as that lay when it was let go: which way that looked, and how far
   *  its arm had swung */
  readonly load: { readonly type: string; readonly nth: number; readonly scale: number; readonly look: number; readonly swing: number };
}

/** The next thrower of an engine lets go. Its load goes straight the way it points, and comes down as far off as `aim` is:
 *  there, that is, if it points there (`bring`). With no aim it goes as far as its crew would aim it. */
export function loose(e: EngineAtWork, aim?: Spot): Shot {
  const { throwers } = engineOf(e.type)!, nth = e.next, thrower = throwers[nth], { load, arm, parts } = thrower;
  const look = e.yaw + e.ways[nth], axis = axisOf(e, thrower), goal = aim ?? spotAhead(e, look), kind = FLIGHTS[parts.load.is];
  const left = aside(e, thrower), ahead = Math.sqrt(Math.max(0, (goal.x - axis.x) ** 2 + (goal.z - axis.z) ** 2 - left * left));
  const to = { ...spot(axis, e.y, look, { ahead, left, up: 0 }, 1), y: goal.y };
  let pos = spot(axis, e.y, look, load, e.scale), flight = flightTo(pos, to, kind), swing = 0, wait = 0;
  if (arm) {
    // An arm lets go when it moves its load the way that is to fly. That way depends on where it is let go, and so on how far
    // the arm has swung: worked out in turns, it is settled after three.
    for (let turn = 0; turn < 3; turn++) {
      const { x, y, z } = flight.vel;
      swing = Math.max(LEAST_SWING, arm.angle - Math.PI / 2 - Math.atan2(y, Math.hypot(x, z)));
      pos = spot(axis, e.y, look, onArm(arm, load.left, swing), e.scale);
      flight = flightTo(pos, to, kind);
    }
    // and it has got as fast by then as that flies, evenly from rest
    const { x, y, z } = flight.vel;
    wait = (2 * swing * arm.length * e.scale) / Math.hypot(x, y, z);
  }
  const at = gameClock.now();
  e.loosed[nth] = { at, swing, seconds: wait };
  e.next = (nth + 1) % throwers.length;
  return { at, wait, flown: 0, seconds: flight.seconds, pos, vel: flight.vel, load: { type: e.type, nth, scale: e.scale, look, swing } };
}
/** Takes a shot on to where it is by now */
export function flyOn(shot: Shot): void {
  const flown = Math.max(0, since(shot) - shot.wait);
  fly(shot, flown - shot.flown);
  shot.flown = flown;
}
/** where the load of an arm is that has swung so far */
const onArm = ({ axle, length, angle }: NonNullable<Thrower['arm']>, left: number, swing: number): Place => (
  { ahead: axle.ahead + length * Math.cos(angle - swing), left, up: axle.up + length * Math.sin(angle - swing) }
);

/** how long after it was set off an arm is wound back, with the next load on it (seconds) */
const WOUND = 1.15;
/** ...and how far it goes on once it has let go (radians), how fast (seconds), and how long it stays there */
const STOPS_AFTER = 0.1, STOPS_IN = 0.05, STAYS = 0.15;

/** how far the arm of the engine's `nth` thrower stands from rest now (radians) */
export function swungBy(e: EngineAtWork, nth: number): number {
  const shot = e.loosed[nth];
  if (!shot?.swing) return 0;
  const { swing, seconds } = shot, gone = since(shot);
  if (gone < seconds) return swing * (gone / seconds) ** 2;
  const back = clamp((gone - seconds - STAYS) / (WOUND - seconds - STAYS), 0, 1);
  return (swing + STOPS_AFTER * Math.min(1, (gone - seconds) / STOPS_IN)) * (1 - back * back * (3 - 2 * back));
}
/** whether there is a load on its `nth` thrower now */
export function loaded(e: EngineAtWork, nth: number): boolean {
  const shot = e.loosed[nth];
  return !shot || since(shot) < shot.seconds || since(shot) >= WOUND;
}

/** where whoever works an engine is, as it stands now: what is under his feet, or the seat; null if nobody mans one like it */
export function crewSpot(e: EngineAtWork): (Spot & { seated: boolean }) | null {
  const { crew, throwers: [first] } = engineOf(e.type)!;
  if (!crew) return null;
  const { at, seated, onTurret } = crew;
  return { ...(onTurret ? spot(axisOf(e, first), e.y, e.yaw + e.ways[0], at, e.scale) : spotOn(e, at)), seated };
}

// ---- the engines among the placed pieces ----

/** those that somebody works, and those on their way back to how they stand, by the piece's id */
const working = new Map<string, EngineAtWork>();
onSessionReset(() => working.clear());

/** the engine that a placed piece is, for somebody to work */
export function engineAt(b: PlacedBuilding): EngineAtWork {
  const { x, y, z, turn, scale } = standsAt(b), stands = lookOf(b.type, turn);
  let e = working.get(b.id);
  if (e?.type !== b.type) working.set(b.id, e = newEngine(b.type, { x, y, z }, stands, scale));
  return Object.assign(e, { x, y, z, stands, scale });
}

/** the same, if anybody works it */
export const engineAtWork = (id: string): EngineAtWork | undefined => working.get(id);

/** an engine that nobody has had a hand on for so long is left (ms of play: some frames, for those who work one do it at
 *  different times in a frame) */
const LEFT_FOR = 150;
/** ...and comes back round to how it stood, this fast (radians a second) */
const BACK = 1;
/** One frame of the engines that have been left (emplacements.ts) */
export function restEngines(dt: number): void {
  for (const [id, e] of working) {
    if (gameClock.now() - e.tended < LEFT_FOR) continue;
    bring(e, null, BACK, dt);
    const { throwers } = engineOf(e.type)!, atRest = e.yaw === e.stands && throwers.every(({ rest }, i) => e.ways[i] === rest);
    if (atRest && e.loosed.every((shot) => !shot || since(shot) >= WOUND)) working.delete(id);
  }
}

exposeDebug('__kkengines', working);
