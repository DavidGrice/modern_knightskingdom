// What the trader's ship in the Lantern Harbor has on board and what its captain is looking for: other things every day. She sells for less than
// the merchant asks, each ware once a day, and pays half as much again for the one thing she wants.
import { mulberry32 } from '@/lib/rng';
import { memoLast } from '@/lib/memo';
import { SELL_PRICES } from '../../data/trade';
import type { ItemId, PlacesMemory } from '../../types';
import { isThere } from '../finds';

export interface Ware { item: ItemId; qty: number; price: number }
/** (none of them for less than anybody can sell it on for) */
export const WARES: readonly Ware[] = [
  { item: 'iron_bar', qty: 3, price: 33 }, { item: 'silver_bar', qty: 1, price: 20 }, { item: 'leather', qty: 5, price: 22 }, { item: 'steel_bar', qty: 2, price: 24 }, { item: 'black_bar', qty: 1, price: 25 },
  { item: 'potion_heal', qty: 1, price: 8 }, { item: 'arrow', qty: 16, price: 10 }, { item: 'bolt', qty: 12, price: 12 }, { item: 'dye_tyrian', qty: 1, price: 30 }, { item: 'dye_bark', qty: 1, price: 18 }, { item: 'stone', qty: 8, price: 22 }, { item: 'plank', qty: 8, price: 22 },
];
const WANTED: readonly ItemId[] = ['plank', 'stone', 'bread', 'iron_ore', 'cooked_fish', 'wheat', 'pottage', 'fish_stew', 'leather'];
/** how many wares she shows in a day, and how many of what she wants she takes */
export const SHOWS = 3, TAKES = 20;

/** what it is on a day */
export const cargo = memoLast((day: number): { wares: readonly Ware[]; wants: ItemId; pays: number } => {
  const rnd = mulberry32(4100 + day), all = [...WARES], wares = Array.from({ length: SHOWS }, () => all.splice(Math.floor(rnd() * all.length), 1)[0]);
  const wanted = WANTED.filter((item) => !wares.some((ware) => ware.item === item)), wants = wanted[Math.floor(rnd() * wanted.length)];
  return { wares, wants, pays: SELL_PRICES[wants]! * 1.5 };
});
/** what every key begins with under which a trade with her is kept (PlacesMemory.taken) */
export const TRADED = 'ware ';
export const wareKey = ({ item }: Ware): string => `${TRADED}${item}`;
export const WANTS_KEY = `${TRADED}wanted`;
/** those of them that are still to be had */
export const waresLeft = (places: Pick<PlacesMemory, 'taken'>, today: number): Ware[] => cargo(today).wares.filter((ware) => isThere(wareKey(ware), 1, places, today));
