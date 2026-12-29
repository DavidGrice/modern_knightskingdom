// Who is on the road now, what stands beside it, and what is being said: the list the others of this folder change and the
// drawing goes by. It leans on nothing but the sizes of things, so that whoever asks what is in the way (solids.ts) can ask
// here too.
import { create } from 'zustand';
import { clamp, ownToWorld } from '@/lib/math';
import { sizeOf } from '../data/dressing';
import type { Round } from '../solidGeometry';
import type { Folk, Talk, Thing } from './types';

interface OnTheRoad { folk: readonly Folk[]; things: readonly Thing[]; talk: Talk | null }
export const useRoad = create<OnTheRoad>(() => ({ folk: [], things: [], talk: null }));

/** nothing is thinner than this to somebody who walks into it (metres), nor made up of more rounds than so many */
const THIN = 0.25, MOST = 4;

/** What stands beside the road is as round to walk into as a tree is: a tent or a bench a row of rounds, side by side. It
 *  comes and goes with whoever set it down, so the walkers' grid is not made anew for it, as it would be for a wall. */
export const roundsOf = (things: readonly Thing[], region: string | null): Round[] => (
  things.filter((t) => t.region === region).flatMap(({ x, z, yaw, of }) => of.flatMap((one) => {
    const [wide, , deep] = sizeOf(one.what), r = Math.max(THIN, Math.min(wide, deep) / 2), long = Math.max(wide, deep);
    const many = clamp(Math.ceil(long / (2 * r)), 1, MOST), at = ownToWorld({ x, z, turn: yaw }, one.x, one.z);
    return Array.from({ length: many }, (_, i) => {
      const along = many > 1 ? (long / 2 - r) * ((2 * i) / (many - 1) - 1) : 0;
      return { ...ownToWorld({ ...at, turn: yaw + (one.yaw ?? 0) }, wide > deep ? along : 0, wide > deep ? 0 : along), r };
    });
  }))
);
