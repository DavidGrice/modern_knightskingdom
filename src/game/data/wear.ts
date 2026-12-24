// What wears with use, and what the workbench can mend: one table for the swing that wears a thing (useTool), the menus
// that offer to repair it and the repair itself — so that nothing can wear which nothing mends. A halberd, a spear and
// every forged, crested or legendary weapon once did: they went blunt for good.
//
// A condition (the save's `durability`: 0 to 100, as good as new where there is none) is kept by the tool's own id, and
// for a weapon by its slot's, whichever of its tiers is in hand: a Forged Sword wears as `sword`.
import type { ItemId } from '../types';
import { MELEE, bestMeleeTierOwned, meleeTierItem, weaponSlotOfItem } from './melee';
import type { MeleeWeaponId } from './weapons';

type Stock = Partial<Record<ItemId, number>>;
/** the ids a condition is kept under */
export type WearKey = 'axe' | 'pickaxe' | 'fishing_rod' | MeleeWeaponId;

export const WEAR_KEYS: readonly WearKey[] = ['axe', 'pickaxe', 'fishing_rod', ...(Object.keys(MELEE) as MeleeWeaponId[])];
const isWearKey = (id: string | null): id is WearKey => WEAR_KEYS.includes(id as WearKey);

/** the thing in use under `key`: a weapon's best tier owned, or the tool; null when there is none */
export function inUse(key: WearKey, stock: Stock): ItemId | null {
  if (!(key in MELEE)) return (stock[key] ?? 0) > 0 ? key : null;
  const kind = key as MeleeWeaponId;
  const tier = bestMeleeTierOwned(kind, stock);
  return tier && (meleeTierItem(kind, tier) ?? kind);
}

/** whatever is in use and no longer as good as new, for the workbench to mend */
export function wornItems(stock: Stock, durability: Stock): { key: WearKey; item: ItemId; condition: number }[] {
  return WEAR_KEYS.flatMap((key) => {
    const item = inUse(key, stock);
    const condition = durability[key] ?? 100;
    return item && condition < 100 ? [{ key, item, condition }] : [];
  });
}

/** The conditions once `item` has come into `stock` (counted there already): if it is what is now in use, that is as
 *  good as new, however worn what it takes the place of — a sword forged out of a blunt one is sharp. */
export function newInUse(durability: Stock, stock: Stock, item: ItemId): Stock {
  const key = weaponSlotOfItem(item) ?? item;
  if (!isWearKey(key) || (durability[key] ?? 100) >= 100 || inUse(key, stock) !== item) return durability;
  return { ...durability, [key]: 100 };
}
