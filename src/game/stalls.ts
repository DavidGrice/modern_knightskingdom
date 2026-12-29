// The stalls of the homestead's stables: which of its horses stands in which, and how it gets there. Each stable has two
// (data/farmBuilds.ts). A horse has one in the stable it was brought to, or, if that is full, in the first that is not; and
// one with none grazes as before (herd.ts).
import { clamp, clamp01, ownToWorld, worldToOwn, wrapAngle } from '@/lib/math';
import { NOSE } from '@/lib/horses';
import { memoLast } from '@/lib/memo';
import { sizeFor, standsAt } from './data/buildables';
import { STABLE_DOOR, STALLS } from './data/farmBuilds';
import { lookOf } from './data/fronts';
import { frameOf } from './playerPhysics/body';
import { playerState } from './playerState';
import { horses, stabledHorses, type HorseMob } from './riding';
import { firstMet, roomFor, type Solid } from './solidGeometry';
import type { GameState } from './store/gameStore';
import { onSessionReset } from './store/sessionHooks';
import { isBuilt, isHomeBuilding, type PlacedBuilding } from './types';

type At = ReturnType<typeof standsAt>;
/** a horse's place: the stable, how far from the middle of that it is (metres, along the stable's own x and z), and how high
 *  over the ground the straw is there */
export interface Stall { stable: At; own: { x: number; z: number }; floor: number }

type Homestead = Pick<GameState, 'buildings' | 'movingBuilding'>;
/** a stable that has room for horses: they are as large as they are, and in one set down smaller they would stand in its walls */
const hasStalls = (b: PlacedBuilding): boolean => b.type === 'stable' && isHomeBuilding(b) && isBuilt(b) && (b.scale ?? 1) >= 1;
/** (one that is being moved counts, or its horses would move out as long as it is up) */
const stablesIn = memoLast((buildings: Homestead['buildings'], moving: Homestead['movingBuilding']) => (
  (moving ? [...buildings, moving] : buildings).filter(hasStalls)
));

/** which stall each of the horses has been given: in which stable, by its id, and which of the two there. It is theirs for as
 *  long as that stable stands. */
const given = new Map<string, { stable: string; nth: number }>();
onSessionReset(() => given.clear());
const isFree = (stable: string, nth: number): boolean => ![...given.values()].some((g) => g.stable === stable && g.nth === nth);

/** The stall of this horse, if it has one and is not out. One a defender rides keeps its stall for when it is back. */
export function stallOf(horseId: string, { buildings, movingBuilding }: Homestead): Stall | null {
  if (!stabledHorses.ids.includes(horseId) || horses[horseId]?.out) return null;
  const stables = stablesIn(buildings, movingBuilding);
  for (const [id, { stable }] of given) if (!stables.some((b) => b.id === stable)) given.delete(id);
  for (const id of stabledHorses.ids) {
    const free = !given.has(id) && stables.flatMap((b) => STALLS.map((_, nth) => ({ stable: b.id, nth }))).find(({ stable, nth }) => isFree(stable, nth));
    if (free) given.set(id, free);
  }
  const its = given.get(horseId), stable = its && stables.find((b) => b.id === its.stable);
  if (!stable || stable === movingBuilding) return null;
  const at = standsAt(stable), { x, y, z } = STALLS[its.nth];
  return { stable: at, own: { x: x * at.scale, z: z * at.scale }, floor: y * at.scale };
}

/** A horse has been brought to this stable: it has its stall here from now on, if one is free, and is no longer out. */
export function broughtTo(horseId: string, { id }: PlacedBuilding): void {
  const nth = STALLS.findIndex((_, i) => isFree(id, i));
  if (nth >= 0 && given.get(horseId)?.stable !== id) given.set(horseId, { stable: id, nth });
  if (horses[horseId]) horses[horseId].out = false;
}

/** half as wide, and half as deep, as a stable is */
const [WIDE, DEEP] = sizeFor('stable', 0).map((all) => all / 2);
/** how far before the middle of the stable a horse has room to turn round, clear of all that stands there; and how far to its
 *  side it goes round it */
const turnsAt = ({ scale }: At): number => DEEP * scale + NOSE;
const roundIt = ({ scale }: At): number => WIDE * scale + 1.2;
/** whether that is within its walls */
const inside = ({ scale }: At, u: number, v: number, margin = 0): boolean => (
  Math.abs(u) < WIDE * scale + margin && v > -DEEP * scale - margin && v < STABLE_DOOR.z * scale + margin
);

/** how fast it walks to the stable, and steps back into the stall (m/s); how fast it turns (radians a second) */
const WALK = 1.2, BACK = 0.6, TURN = 1.4;
/** One that is farther off than this is put in its stall at once (metres), if the player is as far from it: nobody waits while
 *  it crosses the realm. */
const TOO_FAR = 30;
/** how far to either side of the way into the stall it may be */
const IN_LINE = 0.25;

/** The horse goes on for `dt` seconds towards its stall, and stays there once it has come: round the stable to the front, to
 *  the spot before the stall, about turn, and backwards in. Returns how fast its legs go (m/s), 0 as it stands. */
export function goToStall(h: HorseMob, { stable, own, floor }: Stall, dt: number): number {
  const front = turnsAt(stable), { u, v } = worldToOwn(stable, h.x, h.z);
  const put = (toU: number, toV: number) => {
    Object.assign(h, ownToWorld(stable, toU, toV));
    h.y = floor * clamp01((front - NOSE - toV) / (front - NOSE));
  };
  /** turns it towards `to`; how far it is from that yet */
  const turn = (to: number): number => {
    h.yaw += clamp(wrapAngle(to - h.yaw), -TURN * dt, TURN * dt);
    return Math.abs(wrapAngle(to - h.yaw));
  };
  if (Math.abs(u - own.x) < IN_LINE && v > own.z - IN_LINE && v < front + IN_LINE) {
    if (turn(stable.turn) > 1e-3) return BACK;
    const left = v - own.z;
    put(u + clamp(own.x - u, -BACK * dt, BACK * dt), Math.max(own.z, v - BACK * dt));
    return left > 1e-3 ? BACK : 0;
  }
  const unseen = Math.hypot(playerState.x - h.x, playerState.z - h.z) > TOO_FAR;
  if ((unseen && Math.hypot(u - own.x, v - own.z) > TOO_FAR) || inside(stable, u, v)) {
    put(own.x, own.z);
    h.yaw = stable.turn;
    return 0;
  }
  const side = (u < 0 ? -1 : 1) * roundIt(stable);
  const [toU, toV] = v > front - 0.5 ? [own.x, front]
    : Math.abs(u) > Math.abs(side) - 0.3 ? [side, front]
      : v > 0 ? [u, front] : [side, v];
  h.y = 0;
  // (it walks ahead, and never sideways: so it turns first)
  const off = turn(stable.turn + Math.atan2(toU - u, toV - v)), far = Math.hypot(toU - u, toV - v);
  const step = Math.min(1, WALK * clamp01(Math.cos(off)) * dt / far);
  put(u + (toU - u) * step, v + (toV - v) * step);
  h.y = 0;
  return WALK;
}

/** Whether whoever is at (x, z) could get to the horse of a stall: they are before the stable, or in it. The walls to its
 *  sides and its back are closed. */
export function reachesStall({ stable }: Stall, { x, z }: { x: number; z: number }): boolean {
  const { u, v } = worldToOwn(stable, x, z);
  return Math.abs(u) < WIDE * stable.scale && v > -DEEP * stable.scale;
}

/** how far to the side of the way out of a stall one may come to, if there is no room straight ahead (metres) */
const ASIDE = [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4].flatMap((far) => (far ? [far, -far] : [0]));

/** Where somebody gets into the saddle who stands in a stall as they do, for in it they are too tall for the arch: before the
 *  stable, as far out as a horse has room to turn, and nearer if something stands there. They look away from it. Null for
 *  whoever is in none, and if there is no room for them before it. */
export function ledOut(buildings: readonly PlacedBuilding[], solids: readonly Solid[], { x, z }: { x: number; z: number }): { x: number; z: number; yaw: number } | null {
  const b = buildings.find((one) => {
    if (one.type !== 'stable' || !isHomeBuilding(one) || !isBuilt(one)) return false;
    const { u, v } = worldToOwn(standsAt(one), x, z);
    return inside(standsAt(one), u, v, 0.3);
  });
  if (!b) return null;
  const at = standsAt(b), { r, tall, step } = frameOf(true), front = STABLE_DOOR.z * at.scale;
  const [ahead] = STALLS.map((stall) => stall.x * at.scale).sort((one, other) => {
    const { u } = worldToOwn(at, x, z);
    return Math.abs(one - u) - Math.abs(other - u);
  });
  // (nothing but the open is between that and the arch: it is on this side of a wall)
  const arch = ownToWorld(at, ahead, front + 0.1), chest = at.y + 1.5;
  for (let out = turnsAt(at); out > front + r; out -= 0.1) for (const aside of ASIDE) {
    const to = ownToWorld(at, ahead + aside, out);
    if (roomFor(solids, [], to.x, to.z, { r, low: at.y + step, high: at.y + tall })
      && firstMet(solids, arch.x, chest, arch.z, to.x - arch.x, 0, to.z - arch.z) === Infinity) return { ...to, yaw: lookOf('stable', at.turn) };
  }
  return null;
}
