// The woods of the open country: where each of its trees stands. They are worked out piece by piece of the country's lattice
// (country.ts), the first time anybody asks for them, and are the same every time.
//
// A leaf, like all of the plan.
import { UNIT, WORLD_SCALE } from '@/lib/scale';
import { CELL, countryY, fromTaken, isOpen, PIECE, PIECES, REACH, riverFar, roadFar, rolling, shoreAt } from './country';
import { CLEARINGS } from './clearings';
import { hash2 } from './noise';
import { boxOf, depthIn, isWild, LOTS } from './plan';

export interface Grown { x: number; y: number; z: number; yaw: number; /** times its model at the size of a brick */ scale: number; tall: boolean }

/** two trees are never much closer to each other than this, and no part of a wood is denser (metres) */
const APART = 8;
/** how far they keep off a road, the river, the shore, and whatever is not the country's (metres) */
const KEEP_OFF = { road: 6.5, river: 13, shore: 30, place: 10 };

/** the squares of the wild places, which have trees of their own */
const lots = Object.entries(LOTS).filter(([place]) => isWild(place)).map(([, it]) => boxOf(it));

/** how thick the woods are at a spot: 0 where there is none, 1 where a tree stands on every spot there is for one */
export function dense(x: number, z: number): number {
  const wood = rolling(x, z, 104, 21) * 0.7 + rolling(x, z, 37, 22) * 0.3;
  return Math.max(0.012, Math.min(0.85, (wood - 0.53) * 7));
}

const known = new Map<number, readonly Grown[]>();
export function treesIn(px: number, pz: number): readonly Grown[] {
  if (px < 0 || pz < 0 || px >= PIECES.x || pz >= PIECES.z) return [];
  const key = pz * PIECES.x + px, there = known.get(key);
  if (there) return there;
  const trees: Grown[] = [], x0 = REACH.x0 + px * PIECE * CELL, z0 = REACH.z0 + pz * PIECE * CELL, many = Math.floor((PIECE * CELL) / APART);
  for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
    const [u, v] = [px * many + i, pz * many + j], [x, z] = [x0 + (i + 0.15 + 0.7 * hash2(u, v, 31)) * APART, z0 + (j + 0.15 + 0.7 * hash2(u, v, 32)) * APART];
    if (hash2(u, v, 33) > dense(x, z) || !isOpen(x, z) || lots.some((box) => depthIn(box, x, z) > -KEEP_OFF.place) || fromTaken(x, z) < KEEP_OFF.place || roadFar(x, z) < KEEP_OFF.road || riverFar(x, z) < KEEP_OFF.river) continue;
    if (shoreAt(x, z) < KEEP_OFF.shore || Math.hypot(x - 1656, z + 1976) < 320 || CLEARINGS.some((at) => Math.hypot(x - at.x, z - at.z) < at.r)) continue;
    const scale = (0.95 + 0.75 * hash2(u, v, 34)) * WORLD_SCALE / UNIT;
    trees.push({ x, y: countryY(x, z) - 0.1, z, yaw: hash2(u, v, 35) * 2 * Math.PI, scale, tall: hash2(u, v, 36) < 0.25 + 0.6 * rolling(x, z, 160, 23) });
  }
  known.set(key, trees);
  return trees;
}

/** all trees no farther than `far` from a spot (metres) */
export function treesNear(x: number, z: number, far: number): Grown[] {
  const at = (v: number, from: number) => Math.floor((v - from) / (PIECE * CELL)), out: Grown[] = [];
  for (let pz = at(z - far, REACH.z0); pz <= at(z + far, REACH.z0); pz++) for (let px = at(x - far, REACH.x0); px <= at(x + far, REACH.x0); px++) {
    for (const tree of treesIn(px, pz)) if ((tree.x - x) ** 2 + (tree.z - z) ** 2 < far * far) out.push(tree);
  }
  return out;
}
