// What a feast costs, and for how long it makes the homestead merry. Who comes to one and what happens there: game/feast/.
import type { Happening, ItemId } from '../types';
import { FARE } from '../supper';

/** so many dishes are on the tables, all of them from the player's stores: bread first, then cooked fish, then pottage */
export const DISHES = 10;
/** The day of a feast and the next two everybody who lives at home is in good spirits (contentment.ts); then there can be another. */
export const MERRY_FOR = 3;

type Goods = Partial<Record<ItemId, number>>;

/** what a feast takes from the stores, or null with too little there: the player calls it, so nothing is kept back for them */
export function feastFare(stores: Goods): Goods | null {
  const fare: Goods = {};
  let left = DISHES;
  for (const dish of FARE) {
    const many = Math.min(left, stores[dish] ?? 0);
    if (many > 0) fare[dish] = many;
    left -= many;
  }
  return left ? null : fare;
}

/** The day of the last feast is in the Chronicle (chronicle.ts) and nowhere else: whether its good spirits last yet. */
export const isMerry = (chronicle: readonly Happening[], today: number): boolean => (
  chronicle.some(({ kind, day }) => kind === 'feast' && today - day < MERRY_FOR)
);
