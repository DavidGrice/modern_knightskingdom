// Where the torches of the Crypt stand. It is dark down there (ROOFED.crypt in game/env.ts), so they are what one sees by: each room
// has two in opposite corners, and a larger one as many more as it takes that nobody in it is far from any.
import type { DungeonRoom } from './dungeon';

/** how far from a wall a torch stands (metres) */
const OFF_THE_WALL = 1.4;
/** the walls are in lengths of so many metres, and the way out of a room is in the middle of one: a torch may stand where two of them
 *  meet */
const LENGTH = 8;
/** nobody in a room is farther than this from the next torch, if so many of them will do it (metres) */
export const FAR = 9.2;
const MOST = 6;
/** what a room is for stands or lies in its middle, and has this much of the floor to itself (metres) */
const MIDDLE = 2.5;

type Spot = readonly [x: number, z: number];
const between = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** each from the middle of the room */
export function torchesOf({ halfX, halfZ }: Pick<DungeonRoom, 'halfX' | 'halfZ'>): Spot[] {
  const places = (half: number): number[] => {
    const joints = Array.from({ length: Math.round((2 * half) / LENGTH) - 1 }, (_, i) => -half + LENGTH * (i + 1));
    return [OFF_THE_WALL - half, ...joints, half - OFF_THE_WALL];
  };
  const xs = places(halfX), zs = places(halfZ), torches: Spot[] = [[xs[0], zs[0]], [xs[xs.length - 1], zs[zs.length - 1]]];
  const could = xs.flatMap((x) => zs.map((z): Spot => [x, z])).filter((spot) => Math.hypot(...spot) >= MIDDLE);
  const floor = Array.from({ length: 2 * halfX }, (_, i) => i + 0.5 - halfX).flatMap((x) => Array.from({ length: 2 * halfZ }, (_, k): Spot => [x, k + 0.5 - halfZ]));
  /** how much of the floor lies too far from any, with one more there */
  const dark = (more: readonly Spot[]): number => floor.filter((spot) => [...torches, ...more].every((torch) => between(spot, torch) > FAR)).length;
  while (torches.length < MOST && dark([]) > 0) {
    torches.push(could.map((spot) => ({ spot, left: dark([spot]) })).reduce((a, b) => (b.left < a.left ? b : a)).spot);
  }
  return torches;
}
