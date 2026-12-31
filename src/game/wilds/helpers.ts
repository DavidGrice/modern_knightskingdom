// What the plans of the wild places (types.ts) have in common: level ground made in a hilly country, and things strewn over it.
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { mulberry32 } from '@/lib/rng';
import { Lines } from '../realm/lines';
import type { Stands } from './types';

/** a stud and a plate, in metres */
export const STUD = 8 * UNIT, PLATE = 3.2 * UNIT;
export const smooth = (t: number): number => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

/** A round piece of level ground: its middle and how far it reaches (metres), how many plates high it lies, and over how many metres it
 *  goes over into the land round it. What is laid of bricks there stands on it, `up` as many plates as that. */
export interface Pad { x: number; z: number; r: number; up: number; skirt: number }
/** the land with those pads in it: a function as WildPlace's `shape` is one */
export const levelled = (pads: readonly Pad[]) => (x: number, z: number, y: number): number => (
  pads.reduce((high, { x: px, z: pz, r, up, skirt }) => {
    const off = smooth((Math.hypot(x - px, z - pz) - r) / skirt);
    return off < 1 ? up * PLATE + (high - up * PLATE) * off : high;
  }, y)
);

/** whether a spot is no farther than `far` metres from one of those ways */
export function besideWays(ways: readonly (readonly (readonly [number, number])[])[], far: number): (x: number, z: number) => boolean {
  const lines = new Lines(ways, far + 1);
  return (x, z) => lines.far(x, z) < far;
}

/** Spots strewn by chance over a square, `half` metres from its middle to its sides, none nearer to another than `apart`: those of them
 *  that `where` takes, which is told how likely by a number from 0 to 1 (or yes and no). The same ones every time. */
export function strewn(seed: number, half: number, apart: number, where: (x: number, z: number) => number | boolean): { x: number; z: number; rnd: () => number }[] {
  const rnd = mulberry32(seed), many = Math.floor((2 * half) / apart), found: { x: number; z: number; rnd: () => number }[] = [];
  for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
    const [x, z, luck] = [(i + 0.15 + 0.7 * rnd()) * apart - half, (j + 0.15 + 0.7 * rnd()) * apart - half, rnd()];
    if (luck < Number(where(x, z))) found.push({ x, z, rnd });
  }
  return found;
}

/** ...and trees on such spots, as large as those of the open country are; `tall` says how many of them are the tall kind */
export function grove(seed: number, half: number, apart: number, tall: number, where: (x: number, z: number) => number | boolean): { tall: Stands[]; low: Stands[] } {
  const trees = { tall: [] as Stands[], low: [] as Stands[] };
  for (const { x, z, rnd } of strewn(seed, half, apart, where)) (rnd() < tall ? trees.tall : trees.low).push({ x, z, yaw: rnd() * 2 * Math.PI, scale: (0.95 + 0.75 * rnd()) * WORLD_SCALE / UNIT });
  return trees;
}
