// Wave 9 · ARMOR TIERS (iron → forged → castle-crested).
//
// ---------------------------------------------------------------------------
// What the backlog asked for vs. what this pipeline can actually do.
//
// The original has no plates to wear over a chest: its knights have their armor printed on. So whoever wears a tier has the
// chest of one of them in place of their own, its bare sides in that tier's metal (`PLATES`,
// components/character/gear/armor.tsx).
//
// ---------------------------------------------------------------------------
// Shape: ONE TIERED SLOT, not three independent ones. `Villager.gear
// .chestplate` keeps its single field and simply holds a tier now (with legacy
// `true` meaning 'iron' — see ChestplateTier's own comment), so the store
// action that sets it is `setDefenderLoadout`-shaped: upgrading hands the old
// plate back to the Armory instead of destroying it. That is deliberately the
// same shape as this wave's carriers, since it is the same problem.
import type { ChestplateTier, ItemId, Villager } from '../types';
import type { MeleeTier } from './melee';

interface ChestplateDef {
  id: ChestplateTier;
  /** the countable Satchel/Armory item this tier is worn from */
  item: ItemId;
  label: string;
  icon: string;
  /** defender max-HP bonus (Defenders.tsx) */
  hp: number;
  /** player passive damage reduction (combat.ts's armorReduction, which still
   *  caps the whole pool at 0.45 so plate alone never makes you untouchable) */
  reduction: number;
  blurb: string;
}

/** what a helm takes off a blow, as `reduction` says it of a plate */
export const HELMET_REDUCTION = 0.1;

/** worst first — every "best of what I own" scan below walks this backwards */
export const CHESTPLATES: ChestplateDef[] = [
  {
    id: 'iron', item: 'chestplate', label: 'Iron Chestplate', icon: '🦺',
    hp: 6, reduction: 0.2,
    blurb: 'A plain plate of iron. It is the first one you can make.',
  },
  {
    id: 'forged', item: 'chestplate_forged', label: 'Forged Plate', icon: '🔗',
    hp: 10, reduction: 0.28,
    blurb: 'The iron chestplate, made stronger at the forge.',
  },
  {
    id: 'crested', item: 'chestplate_crested', label: 'Castle-Crested Plate', icon: '🏰',
    hp: 16, reduction: 0.36,
    blurb: 'The strongest plate, with gold edges and the crest of the castle.',
  },
];

export const CHESTPLATE_BY_TIER: Record<ChestplateTier, ChestplateDef> =
  Object.fromEntries(CHESTPLATES.map((c) => [c.id, c])) as Record<ChestplateTier, ChestplateDef>;

/** The same by the drawing it is made by (crafting/designs.ts). There is no royal one, and whatever says so is as fine as can be. */
export const TIER_BY_PLAN: Readonly<Record<MeleeTier, ChestplateTier>> = { base: 'iron', forged: 'forged', crested: 'crested', legendary: 'crested' };
export const PLAN_BY_TIER: Readonly<Record<ChestplateTier, MeleeTier>> = { iron: 'base', forged: 'forged', crested: 'crested' };

/** the Armory/Satchel item each tier is worn from — the one place the item
 *  vocabulary and the worn-tier vocabulary are joined, exactly like
 *  CARRIER_ITEM does for the carriers */
export const CHESTPLATE_ITEM: Record<ChestplateTier, ItemId> = {
  iron: 'chestplate', forged: 'chestplate_forged', crested: 'chestplate_crested',
};

/** Which tier a figure is actually wearing, or null for bare-chested. THE one
 *  reader of `gear.chestplate` — legacy saves store `true` for the original
 *  single tier, so nothing else in the codebase should ever switch on that
 *  field directly. (Plain truthiness tests still work everywhere: every tier
 *  name is a non-empty string.) */
export function chestplateTierOf(gear?: Villager['gear']): ChestplateTier | null {
  const c = gear?.chestplate;
  if (!c) return null;
  return c === true ? 'iron' : c;
}

/** defender max-HP bonus for a worn plate — 0 when bare-chested */
export function chestplateHp(gear?: Villager['gear']): number {
  const tier = chestplateTierOf(gear);
  return tier ? CHESTPLATE_BY_TIER[tier].hp : 0;
}
