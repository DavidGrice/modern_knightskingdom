// What there is in the Armory for somebody to have: helmets, plates, weapons, and what to carry in. The same rows serve for one
// of the player's people and for Tam, who has actions of his own in the store.
import { CHESTPLATES, chestplateTierOf } from '@/game/data/armor';
import { ITEMS } from '@/game/data/items';
import { MELEE_TIER_ORDER, meleeTierItem } from '@/game/data/melee';
import { CARRIER_ITEM, CARRIERS, DEFENDER_LOADOUTS, LOADOUT_REQUIRES, LOADOUT_WEAPON } from '@/game/data/villagers';
import type { MeleeTier } from '@/game/data/melee';
import type { ChestplateTier, DefenderLoadout, ItemId, Villager } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import { listed } from '@/lib/words';
import { stockWords, type Choice } from './Choices';

type Stock = Partial<Record<ItemId, number>>;

export const helmets = (gear: Villager['gear'], armory: Stock, put: (on: boolean) => void): Choice[] => {
  const on = !!gear?.helmet, stock = armory.helmet ?? 0;
  return [
    { id: 'none', name: 'Bare-headed', on: !on, pick: () => put(false) },
    { id: 'helmet', name: ITEMS.helmet.name, mark: 'helm', on, not: !stock, words: stockWords(stock, on), pick: () => put(true) },
  ];
};

export const plates = (gear: Villager['gear'], armory: Stock, put: (tier: ChestplateTier | null) => void): Choice[] => {
  const worn = chestplateTierOf(gear);
  return [
    { id: 'none', name: 'No plate', on: !worn, pick: () => put(null) },
    ...CHESTPLATES.map(({ id, item, label }): Choice => { const stock = armory[item] ?? 0, on = worn === id; return { id, name: label, mark: 'plate', on, not: !stock, words: stockWords(stock, on), pick: () => put(id) }; }),
  ];
};

const LOADOUTS: Readonly<Record<DefenderLoadout, { name: string; mark: MarkName }>> = {
  sword_shield: { name: 'Sword and shield', mark: 'sword' }, halberd: { name: 'Halberd', mark: 'halberd' }, bow: { name: 'Crossbow', mark: 'crossbow' },
};
/** `melee`: only what one strikes with. */
export const weapons = (current: DefenderLoadout | undefined, armory: Stock, put: (loadout: DefenderLoadout | null) => void, melee = false): Choice[] => [
  { id: 'none', name: 'Bare hands', mark: 'hand', words: 'Hits much softer', on: !current, pick: () => put(null) },
  ...DEFENDER_LOADOUTS.filter(({ id }) => !melee || id !== 'bow').map(({ id }): Choice => {
    const on = current === id, parts = Object.entries(LOADOUT_REQUIRES[id]) as [ItemId, number][], lacks = parts.filter(([item, many]) => (armory[item] ?? 0) < many);
    const sets = Math.min(...parts.map(([item, many]) => Math.floor((armory[item] ?? 0) / many)));
    return { ...LOADOUTS[id], id, on, not: !!lacks.length, words: on || !lacks.length ? stockWords(sets, on) : `No ${listed(lacks.map(([item]) => ITEMS[item].name))} in the Armory`, pick: () => put(id) };
  }),
];

/** how finely the weapon they carry is made; none for a crossbow, which there is only one of */
export const makes = (current: DefenderLoadout | undefined, tier: MeleeTier = 'base', armory: Stock, put: (tier: MeleeTier) => void): Choice[] => {
  const kind = current && LOADOUT_WEAPON[current];
  return kind ? MELEE_TIER_ORDER.map((it): Choice => {
    const item = meleeTierItem(kind, it)!, stock = armory[item] ?? 0, on = tier === it;
    return { id: it, name: ITEMS[item].name, mark: ITEMS[item].mark, on, not: !stock, words: stockWords(stock, on), pick: () => put(it) };
  }) : [];
};

export const carriers = (gear: Villager['gear'], armory: Stock, put: (tier: 'basket' | 'cart' | null) => void): Choice[] => [
  { id: 'none', name: 'Bare arms', mark: 'hand', on: !gear?.carrier, pick: () => put(null) },
  ...CARRIERS.map(({ id, label, blurb }): Choice => {
    const item = CARRIER_ITEM[id], stock = armory[item] ?? 0, on = gear?.carrier === id;
    return { id, name: label, mark: ITEMS[item].mark, on, not: !stock, words: `${blurb}. ${stockWords(stock, on)}`, pick: () => put(id) };
  }),
];
