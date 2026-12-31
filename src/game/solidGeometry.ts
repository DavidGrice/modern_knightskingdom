// What stands in the way of somebody who walks, stands, climbs or shoots, asked of a list of solid things (game/solids.ts
// has the lists, data/shapes.ts what is solid of each).
//
// A leaf of numbers: a thing is a few boxes in a frame of its own, set down at a spot and turned, and every question is put
// to it in that frame. Whoever walks is a circle, as wide as they are, between two heights: a box that is all under the one
// is a step, or the ground they stand on, and one that is all over the other they pass beneath. Hundreds of things are asked
// about in a frame, so what is out of reach is told apart by its distance alone, and nothing is made along the way.
import { entersBox } from '@/lib/segmentBox';
import type { Shape } from './data/shapes';

/** something solid, where it stands: at the height y over (x, z), and turned (cos and sin of its turn about the upright) */
export interface Solid {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly cos: number;
  readonly sin: number;
  readonly shape: Shape;
  /** The way through it is too narrow for the cells of the walkers' grid (nav/grid.ts): it is left out of them, or a door
   *  that stands open would be shut to everybody but the player. */
  readonly narrow?: true;
  /** they go round all of it, and step over none that is low enough for that */
  readonly goneRound?: true;
  /** the piece that it is, if somebody built it: the id of the building, or of the castle and the socket it is on there */
  readonly of?: string;
  readonly socket?: string;
}

export const solidAt = (
  shape: Shape, { x, y = 0, z, turn = 0 }: { x: number; y?: number; z: number; turn?: number }, piece?: Pick<Solid, 'of' | 'socket'>,
): Solid => (
  { x, y, z, cos: Math.cos(turn), sin: Math.sin(turn), shape, ...piece }
);

/** something round that stands from the ground up, however high one is: a tree, a rock */
export interface Round { readonly x: number; readonly z: number; readonly r: number }

/** somebody who stands upright: how far they reach to every side, and from what height to what height something stops them */
export interface Body { readonly r: number; readonly low: number; readonly high: number }

/** what is less than this in somebody's way only touches them (metres) */
const TOUCH = 1e-6;
/** how often somebody is put out of what is the most in their way, before there is said to be no room for them */
const ROUNDS = 12;

/** what is the most in somebody's way: how far, and which way out of it is the shortest (written by mostInTheWay) */
const most = { depth: 0, x: 0, z: 0 };

/** Finds what is the most in the way of somebody at (x, z), if anything is. */
function mostInTheWay(solids: readonly Solid[], rounds: readonly Round[], x: number, z: number, { r, low, high }: Body): boolean {
  most.depth = TOUCH;
  for (const { x: sx, y, z: sz, cos, sin, shape } of solids) {
    const dx = x - sx, dz = z - sz, reach = shape.reach + r;
    if (dx * dx + dz * dz >= reach * reach || y + shape.top <= low || y + shape.low >= high) continue;
    const u = dx * cos - dz * sin, v = dx * sin + dz * cos;
    for (const [x0, y0, z0, x1, y1, z1] of shape.blocks) {
      if (y + y1 <= low || y + y0 >= high) continue;
      // from the nearest spot of the box to them, or if they are in it, from them to its nearest side
      let a = u < x0 ? u - x0 : u > x1 ? u - x1 : 0, b = v < z0 ? v - z0 : v > z1 ? v - z1 : 0, depth: number;
      if (a || b) {
        const away = Math.hypot(a, b);
        depth = r - away;
        a /= away;
        b /= away;
      } else {
        const west = u - x0, east = x1 - u, north = v - z0, south = z1 - v, least = Math.min(west, east, north, south);
        depth = r + least;
        a = least === west ? -1 : least === east ? 1 : 0;
        b = a ? 0 : least === north ? -1 : 1;
      }
      if (depth <= most.depth) continue;
      most.depth = depth;
      most.x = a * cos + b * sin;
      most.z = b * cos - a * sin;
    }
  }
  for (const { x: cx, z: cz, r: thick } of rounds) {
    const dx = x - cx, dz = z - cz, reach = thick + r, d2 = dx * dx + dz * dz;
    if (d2 >= reach * reach) continue;
    const away = Math.sqrt(d2), depth = reach - away;
    if (depth <= most.depth) continue;
    most.depth = depth;
    most.x = away ? dx / away : 1;
    most.z = away ? dz / away : 0;
  }
  return most.depth > TOUCH;
}

/** whether there is room for somebody at a spot */
export const roomFor = (solids: readonly Solid[], rounds: readonly Round[], x: number, z: number, body: Body): boolean => (
  !mostInTheWay(solids, rounds, x, z, body)
);

/** Where somebody is who would be at (x, z): put out of whatever is in their way there, the shortest way, so that they slide
 *  along a wall they walk into. Null if there is no room for them near by. */
export function putOutOf(solids: readonly Solid[], rounds: readonly Round[], x: number, z: number, body: Body): { x: number; z: number } | null {
  for (let i = 0; i < ROUNDS; i++) {
    if (!mostInTheWay(solids, rounds, x, z, body)) return { x, z };
    x += most.x * most.depth;
    z += most.z * most.depth;
  }
  return null;
}

/** how far out room is looked for, and in how small steps (metres), how many ways, and with how much to spare round them */
const LOOK = { out: 10, step: 0.2, ways: 24, spare: 0.06 };

/** The nearest spot to (x, z) with room for somebody, and no slot that fits them exactly, for they might not find out of that
 *  again: for whoever is in the middle of something, since it was built round them, or a gate came down on them. Null if there
 *  is none within ten metres. No spot counts that is `barred`. */
export function nearestRoom(
  solids: readonly Solid[], rounds: readonly Round[], x: number, z: number, { r, low, high }: Body, barred: (x: number, z: number) => boolean = () => false,
): { x: number; z: number } | null {
  const broad = { r: r + LOOK.spare, low, high };
  for (let out = 0; out <= LOOK.out; out += LOOK.step) {
    for (let way = 0; way < (out ? LOOK.ways : 1); way++) {
      const a = (way / LOOK.ways) * Math.PI * 2, at = { x: x + Math.cos(a) * out, z: z + Math.sin(a) * out };
      if (roomFor(solids, rounds, at.x, at.z, broad) && !barred(at.x, at.z)) return at;
    }
  }
  return null;
}

/** what of `solids` anybody could be stopped by who stays within `r` of a spot */
export const within = (solids: readonly Solid[], x: number, z: number, r: number): Solid[] => (
  solids.filter((s) => Math.hypot(x - s.x, z - s.z) < s.shape.reach + r)
);

/** how far outside of a box a spot is, seen from above, in the box's own frame (0: over or under it) */
const beside = (u: number, v: number, x0: number, z0: number, x1: number, z1: number): number => (
  Math.hypot(u < x0 ? x0 - u : u > x1 ? u - x1 : 0, v < z0 ? z0 - v : v > z1 ? v - z1 : 0)
);

/** The highest top there is under a spot, or no farther than `r` from being so, that is no higher than `upTo`; -Infinity if
 *  there is none: what holds up somebody who could step up so high. */
export function topUnder(solids: readonly Solid[], x: number, z: number, r: number, upTo: number): number {
  let highest = -Infinity;
  for (const { x: sx, y, z: sz, cos, sin, shape } of solids) {
    const dx = x - sx, dz = z - sz, reach = shape.reach + r;
    if (dx * dx + dz * dz >= reach * reach || y + shape.top <= highest) continue;
    const u = dx * cos - dz * sin, v = dx * sin + dz * cos;
    for (const [x0, , z0, x1, y1, z1] of shape.blocks) {
      if (y + y1 > highest && y + y1 <= upTo && beside(u, v, x0, z0, x1, z1) <= r) highest = y + y1;
    }
  }
  return highest;
}

/** The lowest underside there is over a spot, or no farther than `r` from being so, that is higher than `over`; Infinity if
 *  there is none: what somebody who jumps knocks their head on. */
export function undersideOver(solids: readonly Solid[], x: number, z: number, r: number, over: number): number {
  let lowest = Infinity;
  for (const { x: sx, y, z: sz, cos, sin, shape } of solids) {
    const dx = x - sx, dz = z - sz, reach = shape.reach + r;
    if (dx * dx + dz * dz >= reach * reach || y + shape.top <= over) continue;
    const u = dx * cos - dz * sin, v = dx * sin + dz * cos;
    for (const [x0, y0, z0, x1, , z1] of shape.blocks) {
      if (y + y0 > over && y + y0 < lowest && beside(u, v, x0, z0, x1, z1) <= r) lowest = y + y0;
    }
  }
  return lowest;
}

/** How far along the straight way from (x, z), which is (dx, dz) long, 0 to 1, somebody first comes up against something of
 *  `solids`, seen from above; Infinity if they do not. What they are up against where it begins, or in, is not in their way. */
export function barredAt(solids: readonly Solid[], x: number, z: number, dx: number, dz: number, { r, low, high }: Body): number {
  let first = Infinity;
  for (const { x: sx, y, z: sz, cos, sin, shape } of solids) {
    if (y + shape.top <= low || y + shape.low >= high) continue;
    const mx = x - sx, mz = z - sz, u = mx * cos - mz * sin, v = mx * sin + mz * cos, du = dx * cos - dz * sin, dv = dx * sin + dz * cos;
    let at = Infinity;
    for (const [x0, y0, z0, x1, y1, z1] of shape.blocks) {
      if (y + y1 > low && y + y0 < high) at = Math.min(at, entersBox(u, 0, v, du, 0, dv, x0 - r, x1 + r, 0, 0, z0 - r, z1 + r) ?? Infinity);
    }
    if (at > 0 && at < first) first = at;
  }
  return first;
}

/** What of `solids` somebody comes up against first on the straight way from (x, z), which is (dx, dz) long, or is in where it
 *  begins. Null if there is nothing. */
export function metFirst<T extends Solid>(solids: readonly T[], x: number, z: number, dx: number, dz: number, body: Body): T | null {
  let first = Infinity, met: T | null = null;
  for (const s of solids) {
    const at = roomFor([s], [], x, z, body) ? barredAt([s], x, z, dx, dz, body) : 0;
    if (at < first) {
      first = at;
      met = s;
    }
  }
  return met;
}

/** no floor is more even than this (metres) */
const EVEN = 0.01;
/** eight ways out from a spot, and none at all */
const ROUND_ABOUT = [[0, 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)])];
/** Whether the floor at a spot is at the height `y` for `r` to every side: one that somebody stands on with both feet, and not
 *  the top of a battlement. */
export const levelRound = (solids: readonly Solid[], x: number, z: number, y: number, r: number): boolean => (
  ROUND_ABOUT.every(([dx, dz]) => Math.abs(topUnder(solids, x + dx * r, z + dz * r, 0, y + EVEN) - y) <= EVEN)
);

/** Whoever looks or shoots from behind something low leans over it: how far from them it may be, how high it may reach, and
 *  the height of their feet. What goes on beneath that is the wall they stand on, and nobody looks through that. */
export interface Lean { readonly near: number; readonly under: number; readonly feet: number }

/** How far along the straight way from (x, y, z), which is (dx, dy, dz) long, 0 to 1, it first meets anything of `solids`; 0
 *  if it starts in something, Infinity if nothing is on it. With `lean`, what they lean over is not in the way. */
export function firstMet(
  solids: readonly Solid[], x: number, y: number, z: number, dx: number, dy: number, dz: number, lean?: Lean,
): number {
  let first = Infinity;
  const long2 = dx * dx + dz * dz;
  for (const { x: sx, y: base, z: sz, cos, sin, shape } of solids) {
    // how near its middle the way goes by, seen from above
    const mx = x - sx, mz = z - sz, t = long2 ? Math.max(0, Math.min(1, -(mx * dx + mz * dz) / long2)) : 0;
    const px = mx + dx * t, pz = mz + dz * t;
    if (px * px + pz * pz > shape.reach * shape.reach) continue;
    if (Math.max(y, y + dy) < base + shape.low || Math.min(y, y + dy) > base + shape.top) continue;
    const u = mx * cos - mz * sin, v = mx * sin + mz * cos, du = dx * cos - dz * sin, dv = dx * sin + dz * cos;
    for (const [x0, y0, z0, x1, y1, z1] of shape.blocks) {
      const over = lean && base + y1 <= lean.under && beside(u, v, x0, z0, x1, z1) < lean.near;
      const top = over ? Math.min(y1, lean.feet - base) : y1;
      if (top <= y0) continue;
      const at = entersBox(u, y - base, v, du, dy, dv, x0, x1, y0, top, z0, z1);
      if (at !== null && at < first) first = at;
    }
  }
  return first;
}
