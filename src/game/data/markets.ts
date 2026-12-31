// The markets away from home: what each place lacks and pays well for, what it has more than enough of, and what is to be had there.
// Whoever lives there buys and sells. A place that holds with the player's side gives them a better price than one that does not.
import type { ItemId } from '../types';
import type { Side } from '../war';
import type { Holder } from './war';

interface Market {
  /** what is dear there, and what is cheap */
  wants: readonly ItemId[];
  plenty: readonly ItemId[];
  /** what one can buy there, and for how much before the market and the haggling */
  sells: readonly { item: ItemId; qty: number; price: number }[];
}

export const MARKETS: Readonly<Record<string, Market>> = {
  // the King's own stores: they feed a castle
  'template-01': { wants: ['bread', 'cooked_fish', 'fish_stew', 'wheat'], plenty: ['iron_bar', 'leather', 'steel_bar'], sells: [{ item: 'iron_bar', qty: 2, price: 24 }, { item: 'leather', qty: 2, price: 10 }, { item: 'bolt', qty: 8, price: 10 }] },
  // the river: fish they have, and no fields
  'template-03': { wants: ['wheat', 'plank', 'bread', 'iron_bar'], plenty: ['fish', 'cooked_fish', 'fish_stew'], sells: [{ item: 'fish', qty: 3, price: 12 }, { item: 'cooked_fish', qty: 2, price: 14 }] },
  // a camp of soldiers and their engines
  'template-04': { wants: ['wood', 'plank', 'stone', 'bread'], plenty: ['iron_bar', 'iron_ore', 'leather'], sells: [{ item: 'iron_ore', qty: 3, price: 16 }, { item: 'bolt', qty: 8, price: 10 }, { item: 'crossbow', qty: 1, price: 52 }] },
  // snow all year
  'template-07': { wants: ['wheat', 'bread', 'wood', 'pottage', 'leather'], plenty: ['stone', 'iron_ore', 'silver_bar'], sells: [{ item: 'stone', qty: 4, price: 11 }, { item: 'iron_ore', qty: 3, price: 16 }, { item: 'silver_bar', qty: 1, price: 23 }] },
  // old stones and good fields
  'template-08': { wants: ['iron_ore', 'iron_bar', 'plank', 'fish'], plenty: ['stone', 'wheat', 'flowers', 'bread'], sells: [{ item: 'wheat', qty: 4, price: 11 }, { item: 'stone', qty: 4, price: 11 }, { item: 'flowers', qty: 2, price: 6 }] },
};
export const hasMarket = (world: string | null | undefined): world is string => !!world && world in MARKETS;

/** how much more a place gives for what it lacks, and how much less for what it has enough of */
export const LACKS = 0.3, ENOUGH = -0.25;
/** ...and what whom it holds with does to that */
const GIVES = { you: 0.1, ours: 0.05, nobody: 0, theirs: -0.15 } as const;

export function standingAt(holder: Holder, side: Side): keyof typeof GIVES {
  return holder === 'you' ? 'you' : holder === 'nobody' ? 'nobody' : holder === side ? 'ours' : 'theirs';
}
/** What a good is worth at a market, as a share of what the merchant at home gives for it. */
export function worthAt(world: string | null | undefined, item: ItemId, holder: Holder, side: Side): number {
  if (!hasMarket(world)) return 1;
  const { wants, plenty } = MARKETS[world];
  return 1 + (wants.includes(item) ? LACKS : plenty.includes(item) ? ENOUGH : 0) + GIVES[standingAt(holder, side)];
}
