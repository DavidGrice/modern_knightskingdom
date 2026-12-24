// The store's lists, one world at a time.
//
// The homestead and the worlds one travels to share a single set of coordinates, and the eight worlds lie closer
// together than they are wide: a spot in one of them is a spot in its neighbour as well. Only one is there at a time,
// but what stands in the others stays in the lists — a claim's walls, and a band the player has left behind. So whoever
// looks for something by WHERE it is has to ask for the things of one world, or he finds the next one's: a wall that
// could not be built for a tower nobody could see, a blow that felled a man in another land.
//
// A leaf: the store reads it, so nothing here may lead back to the store.
import { memoLast } from '@/lib/memoLast';
import type { PlacedBuilding, WorldScoped } from './types';

const NONE: readonly never[] = [];

/** Asks one of the store's lists for a world's own: `(list, world)` is what of `list` is in `world` (null or nothing:
 *  the homestead), in the list's order. Sorted out once each time the store puts another list in the last one's place,
 *  so it can be asked in every frame and every loop. */
export function byWorld<T extends WorldScoped>(): (list: readonly T[], world: string | null | undefined) => readonly T[] {
  const sorted = memoLast((list: readonly T[]) => {
    const worlds = new Map<string | null, T[]>();
    for (const one of list) {
      const world = one.world ?? null;
      const others = worlds.get(world);
      if (others) others.push(one);
      else worlds.set(world, [one]);
    }
    return worlds;
  });
  return (list, world) => sorted(list).get(world ?? null) ?? NONE;
}

/** the placed pieces of one world, sites and ruins with them */
export const buildingsIn = byWorld<PlacedBuilding>();
