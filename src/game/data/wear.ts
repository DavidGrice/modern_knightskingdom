// What wears with use, and what the workbench can mend: one table for the swing that wears a thing (useTool), the menus
// that offer to repair it and the repair itself — so that nothing can wear which nothing mends. A halberd, a spear and
// every forged, crested or legendary weapon once did: they went blunt for good.
//
// A condition (the save's `durability`: 0 to 100, as good as new where there is none) is kept by the tool's own id. Every
// weapon has one of its own (crafting/pieces.ts); here is that of the one in hand, by its slot's id, whichever of its tiers it
// is of: a Forged Sword wears as `sword`.
import type { ItemId } from '../types';
import { itemOf } from '../crafting/designs';
import { inHand, type Piece } from '../crafting/pieces';
import { nameOf } from '../crafting/words';
import { ITEMS } from './items';
import { MELEE } from './melee';
import type { MeleeWeaponId } from './weapons';

type Stock = Partial<Record<ItemId, number>>;
/** the ids a condition is kept under */
export type WearKey = 'axe' | 'pickaxe' | 'fishing_rod' | MeleeWeaponId;

export const WEAR_KEYS: readonly WearKey[] = ['axe', 'pickaxe', 'fishing_rod', ...(Object.keys(MELEE) as MeleeWeaponId[])];
const isWearKey = (id: string): id is WearKey => WEAR_KEYS.includes(id as WearKey);

/** what the player has, and which of it is what */
interface Has { inventory: Stock; pieces: readonly Piece[] }

/** The thing in use under `key`, and what it is called: the weapon in hand, or the tool; null when there is none. */
export function inUse(key: WearKey, { inventory, pieces }: Has): { item: ItemId; name: string } | null {
  if (!(key in MELEE)) return (inventory[key] ?? 0) > 0 ? { item: key, name: ITEMS[key].name } : null;
  const hand = inHand(pieces, key as MeleeWeaponId);
  return hand && { item: itemOf(hand), name: nameOf(hand) };
}

/** whatever is in use and no longer as good as new, for the workbench to mend */
export function wornItems(has: Has, durability: Stock): { key: WearKey; item: ItemId; name: string; condition: number }[] {
  return WEAR_KEYS.flatMap((key) => {
    const it = inUse(key, has), condition = durability[key] ?? 100;
    return it && condition < 100 ? [{ key, ...it, condition }] : [];
  });
}

/** The conditions once `item` has come into `stock` (counted there already): a new tool is what is used from then on, and as
 *  good as new, however worn the last one was. (A weapon that comes is sharp by itself.) */
export function newInUse(durability: Stock, item: ItemId): Stock {
  return isWearKey(item) && !(item in MELEE) && (durability[item] ?? 100) < 100 ? { ...durability, [item]: 100 } : durability;
}
