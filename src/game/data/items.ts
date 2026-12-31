import type { MarkName } from '@/lib/marks';
import type { ItemId } from '../types';
import { JEWELS, jewelItem, jewelName, type JewelItem, type Stone } from '../crafting/jewels';
import { listed, several } from '@/lib/words';

interface ItemDef {
  id: ItemId;
  name: string;
  icon: string; // the emoji that the windows of the old interface show
  mark: MarkName; // the mark drawn for it
}

const JEWEL_ICONS: Record<Stone, string> = { ruby: '🔴', sapphire: '🔵', emerald: '🟢', diamond: '💎' };

export const ITEMS: Record<ItemId, ItemDef> = {
  wood: { id: 'wood', name: 'Wood Log', icon: '🪵', mark: 'wood' },
  plank: { id: 'plank', name: 'Plank', icon: '🟫', mark: 'plank' },
  stone: { id: 'stone', name: 'Stone', icon: '🪨', mark: 'stone' },
  iron_ore: { id: 'iron_ore', name: 'Iron Ore', icon: '⛏️', mark: 'iron' },
  iron_bar: { id: 'iron_bar', name: 'Iron Bar', icon: '🔩', mark: 'iron' },
  fish: { id: 'fish', name: 'Raw Fish', icon: '🐟', mark: 'fish' },
  cooked_fish: { id: 'cooked_fish', name: 'Cooked Fish', icon: '🍖', mark: 'fish' },
  flowers: { id: 'flowers', name: 'Wildflowers', icon: '🌼', mark: 'flower' },
  axe: { id: 'axe', name: 'Woodcutter Axe', icon: '🪓', mark: 'axe' },
  pickaxe: { id: 'pickaxe', name: 'Pickaxe', icon: '⚒️', mark: 'pick' },
  fishing_rod: { id: 'fishing_rod', name: 'Fishing Rod', icon: '🎣', mark: 'rod' },
  hammer: { id: 'hammer', name: 'Builder Hammer', icon: '🔨', mark: 'hammer' },
  sword: { id: 'sword', name: 'Knight Sword', icon: '⚔️', mark: 'sword' },
  shield: { id: 'shield', name: 'Kingdom Shield', icon: '🛡️', mark: 'shield' },
  crossbow: { id: 'crossbow', name: 'Crossbow', icon: '🏹', mark: 'crossbow' },
  bolt: { id: 'bolt', name: 'Crossbow Bolt', icon: '➶', mark: 'bolt' },
  longbow: { id: 'longbow', name: 'Longbow', icon: '🏹', mark: 'longbow' },
  arrow: { id: 'arrow', name: 'Arrow', icon: '➶', mark: 'shaft' },
  gold: { id: 'gold', name: 'Gold Coin', icon: '🪙', mark: 'gold' },
  wheat: { id: 'wheat', name: 'Wheat', icon: '🌾', mark: 'wheat' },
  bread: { id: 'bread', name: 'Fresh Bread', icon: '🍞', mark: 'bread' },
  helmet: { id: 'helmet', name: 'Iron Helm', icon: '🪖', mark: 'helm' },
  chestplate: { id: 'chestplate', name: 'Iron Chestplate', icon: '🦺', mark: 'plate' },
  halberd: { id: 'halberd', name: 'Halberd', icon: '🔱', mark: 'halberd' },
  // Wave 7 · the halberd's opposite number: less weight behind it, more haft
  // in front of it. Deliberately NOT '🔱' too — the two sit side by side in
  // the Satchel and the equip row, so they must be tellable apart at a glance.
  spear: { id: 'spear', name: 'Spear', icon: '🗡️', mark: 'spear' },
  herb: { id: 'herb', name: 'Wild Herb', icon: '🌿', mark: 'herb' },
  potion_heal: { id: 'potion_heal', name: 'Healing Draught', icon: '🧪', mark: 'healing' },
  potion_stamina: { id: 'potion_stamina', name: 'Stamina Draught', icon: '⚡', mark: 'swiftness' },
  potion_nightvision: { id: 'potion_nightvision', name: 'Night-Vision Brew', icon: '🌙', mark: 'nightsight' },
  // Wave 5: carried, not crafted — a tool-like item in the spirit of the axe,
  // filled at the brook and spent watering a cultivated plot
  water_bucket: { id: 'water_bucket', name: 'Pail of Water', icon: '🪣', mark: 'pail' },
  // Wave 9 · the carrier tiers. Crafted into the Satchel like any other gear,
  // then donated to the Armory and worn by a villager (never by the player —
  // there is no player carry-capacity mechanic to raise). Distinct icons on
  // purpose: they sit side by side in the Armory's Carriers row.
  basket: { id: 'basket', name: 'Woven Basket', icon: '🧺', mark: 'basket' },
  cart: { id: 'cart', name: 'Hand Cart', icon: '🛒', mark: 'cart' },
  // Wave 9 · the two plate tiers above plain iron. Icons chosen to be tellable
  // apart at a glance in the Armory row, same rule the halberd/spear pair
  // above follows: riveted bands for the forged plate, the castle itself for
  // the crested one.
  chestplate_forged: { id: 'chestplate_forged', name: 'Forged Plate', icon: '🔗', mark: 'plate' },
  chestplate_crested: { id: 'chestplate_crested', name: 'Castle-Crested Plate', icon: '🏰', mark: 'plate' },
  // Wave 9 · cooking depth. Three campfire dishes made from things already
  // gatherable — the pottage is the everyday pot, the stew the fisherman's
  // supper, the tart the one thing wildflowers have ever been good for
  // besides a draught.
  pottage: { id: 'pottage', name: 'Herb Pottage', icon: '🥣', mark: 'bowl' },
  fish_stew: { id: 'fish_stew', name: "Fisherman's Stew", icon: '🍲', mark: 'pot' },
  blossom_tart: { id: 'blossom_tart', name: 'Blossom Tart', icon: '🥧', mark: 'tart' },
  // Wave 9 · dyes. Brewed, then spent once to open a palette row for good
  // (data/dyes.ts) — never worn, never eaten.
  dye_woad: { id: 'dye_woad', name: 'Woad Dye', icon: '🔵', mark: 'woad' },
  dye_madder: { id: 'dye_madder', name: 'Madder Dye', icon: '🟠', mark: 'madder' },
  dye_tyrian: { id: 'dye_tyrian', name: 'Tyrian Dye', icon: '🟣', mark: 'shell' },
  dye_bark: { id: 'dye_bark', name: 'Bark Dye', icon: '🟤', mark: 'bark' },
  // Wave 49 (C1) · the sword/halberd tiers above the base weapon.
  // Icons reused across both lines (🔗 for "forged", 👑 for "crested") the
  // same way 🏹 is already shared by crossbow/longbow — the weapon-select row
  // and the Satchel both show the item's NAME alongside the icon, so context
  // (not a unique glyph) is what tells a Forged Sword from a Forged Halberd.
  sword_forged: { id: 'sword_forged', name: 'Forged Sword', icon: '🔗', mark: 'sword' },
  sword_crested: { id: 'sword_crested', name: 'Crested Sword', icon: '👑', mark: 'sword' },
  halberd_forged: { id: 'halberd_forged', name: 'Forged Halberd', icon: '🔗', mark: 'halberd' },
  halberd_crested: { id: 'halberd_crested', name: 'Crested Halberd', icon: '👑', mark: 'halberd' },
  // The rung above Crested: a boss drops it, or a good smith makes it by a royal drawing (crafting/forge.ts).
  sword_legendary: { id: 'sword_legendary', name: 'Legendary Sword', icon: '✨', mark: 'sword' },
  halberd_legendary: { id: 'halberd_legendary', name: 'Legendary Halberd', icon: '✨', mark: 'halberd' },
  // Wave 50 (C4) · the permanent enchantment marker for each weapon line —
  // 🔮 distinct from every tier icon above (🔗/👑/✨) so a glance at the
  // Satchel tells "which tier" apart from "is it enchanted".
  sword_rune: { id: 'sword_rune', name: 'Sword Enchantment', icon: '🔮', mark: 'rune' },
  halberd_rune: { id: 'halberd_rune', name: 'Halberd Enchantment', icon: '🔮', mark: 'rune' },
  // for the forge
  steel_bar: { id: 'steel_bar', name: 'Steel Bar', icon: '🔩', mark: 'iron' },
  silver_bar: { id: 'silver_bar', name: 'Silver Bar', icon: '🔩', mark: 'iron' },
  black_bar: { id: 'black_bar', name: 'Black Iron Bar', icon: '🔩', mark: 'iron' },
  star_bar: { id: 'star_bar', name: 'Star Iron Bar', icon: '🌠', mark: 'iron' },
  leather: { id: 'leather', name: 'Leather Strip', icon: '🟤', mark: 'hide' },
  royal_sword: { id: 'royal_sword', name: 'Royal Sword Drawing', icon: '📜', mark: 'scroll' },
  royal_halberd: { id: 'royal_halberd', name: 'Royal Halberd Drawing', icon: '📜', mark: 'scroll' },
  royal_spear: { id: 'royal_spear', name: 'Royal Spear Drawing', icon: '📜', mark: 'scroll' },
  royal_crossbow: { id: 'royal_crossbow', name: 'Royal Crossbow Drawing', icon: '📜', mark: 'scroll' },
  royal_longbow: { id: 'royal_longbow', name: 'Royal Longbow Drawing', icon: '📜', mark: 'scroll' },
  ...Object.fromEntries(JEWELS.map((jewel) => [jewelItem(jewel), { id: jewelItem(jewel), name: jewelName(jewel), icon: JEWEL_ICONS[jewel.stone], mark: 'jewel' }])) as Record<JewelItem, ItemDef>,
};

/** goods one does not count by the piece: "5 Stone", "3 Fresh Bread" */
const BY_THE_LOT: ReadonlySet<ItemId> = new Set(['stone', 'iron_ore', 'fish', 'cooked_fish', 'wheat', 'bread', 'pottage', 'fish_stew']);

/** what so many of a good are called within a sentence: "Plank" of one, "Planks", "Stone" and "gold" of any number */
export function goodName(id: ItemId, many: number): string {
  if (id === 'gold') return 'gold';
  if (id === 'flowers') return many === 1 ? 'bundle of Wildflowers' : 'bundles of Wildflowers';
  if (id === 'water_bucket') return many === 1 ? 'Pail of Water' : 'Pails of Water';
  const name = ITEMS[id]?.name ?? id;
  return many === 1 || BY_THE_LOT.has(id) ? name : several(name);
}

/** so much of a good: "1 Iron Bar", "8 Wood Logs", "5 Stone", "60 gold" */
export const amountOf = (id: ItemId, many: number): string => `${many} ${goodName(id, many)}`;

/** several goods in a sentence: "12 Wood Logs and 4 Iron Bars" */
export const goodsWords = (goods: Partial<Record<ItemId, number>>): string => listed(Object.entries(goods).map(([id, many]) => amountOf(id as ItemId, many)));

/** foods that can be eaten from the satchel, and the vigour they restore.
 *  (one bar with its number: there are no hearts) */
export const EDIBLES: Partial<Record<ItemId, number>> = {
  fish: 1,
  cooked_fish: 3,
  bread: 4,
  potion_heal: 5,
  // Wave 9 · the cooked ladder continues above the draught rather than
  // alongside it, and each rung costs a rung's worth more work: pottage is one
  // pot of herbs, the stew adds the catch, the tart is three grains and the
  // flowers on top. The Healing Draught stays the cheap emergency top-up (two
  // herbs, drinkable mid-fight); these are a meal you cooked ahead.
  pottage: 6,
  fish_stew: 9,
  blossom_tart: 13,
};

/** potions with a non-heal effect, usable straight from the satchel like food */
export const UTILITY_POTIONS: ItemId[] = ['potion_stamina', 'potion_nightvision'];

/** Which verb the UI should use for a consumable. `EDIBLES` holds draughts
 *  AND dishes (the Healing Draught restores vigour exactly the way food does),
 *  so the verb can't be inferred from which map an item came out of — every
 *  edible read as "click to drink", which was merely odd for bread and plainly
 *  wrong once Wave 9 added a pottage, a stew and a tart. Keyed off the id
 *  prefix because that IS the naming rule for a brewed item here (potion_heal,
 *  potion_stamina, potion_nightvision); anything else is chewed. */
export function consumeVerb(id: ItemId): 'drink' | 'eat' {
  return id.startsWith('potion_') ? 'drink' : 'eat';
}
