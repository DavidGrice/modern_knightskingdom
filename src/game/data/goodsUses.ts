// What a good is for, in words, and which shelf of the satchel it lies on.
import type { ItemId } from '../types';
import { jewelItem, JEWELS } from '../crafting/jewels';
import { STONE_WORDS } from '../crafting/words';
import { capital, listed } from '@/lib/words';
import { BUILDABLES } from './buildables';
import { CHESTPLATES } from './armor';
import { DYE_ROWS } from './dyes';
import { consumeVerb, EDIBLES, goodName, UTILITY_POTIONS } from './items';
import { weaponSlotOfItem } from './melee';
import { RECIPES } from './recipes';

export type Shelf = 'food' | 'stuff' | 'gear' | 'rest';
export const SHELVES: readonly { id: Shelf; name: string }[] = [
  { id: 'food', name: 'Food and drink' },
  { id: 'stuff', name: 'To make and build things with' },
  { id: 'gear', name: 'Tools, weapons and armor' },
  { id: 'rest', name: 'Gold, jewels and other things' },
];

const TOOLS: readonly ItemId[] = ['axe', 'pickaxe', 'fishing_rod', 'hammer'];
const WORN: readonly ItemId[] = ['shield', 'helmet', ...CHESTPLATES.map(({ item }) => item)];

/** what there is to say of those that neither feed anybody nor go into anything that is made */
const FOR: Partial<Record<ItemId, string>> = {
  axe: 'You fell trees with it.',
  pickaxe: 'You break stone and iron ore out of the rocks with it.',
  fishing_rod: 'You catch fish with it, wherever the water has any.',
  hammer: 'You have it in your hand while you build.',
  shield: 'Hold it up and it takes most of a blow. Whoever has one carries it.',
  helmet: 'Whoever has one wears it, and each blow does less harm.',
  bolt: 'Your crossbow shoots them.',
  arrow: 'Your longbow shoots them.',
  gold: 'You pay with it at the market, for land and for whoever works for you.',
  water_bucket: 'Pour it over a plot that you have planted, and more grows there.',
  basket: 'Lay it into the Armory for one of your people: with it they carry more at once.',
  cart: 'Lay it into the Armory for one of your people: with it they carry far more at once.',
  amber: 'The merchant pays well for it, and Marit on the Amber Coast better.',
  leather: 'At the forge it makes a grip that is sure in the hand.',
  steel_bar: 'At the forge you make weapons of it that stay sharp for long.',
  silver_bar: 'At the forge you make weapons of it.',
  black_bar: 'At the forge you make weapons of it.',
  star_bar: 'At the forge you make weapons of it.',
  sword_rune: 'Every sword that you fight with does more harm, for good.',
  halberd_rune: 'Every halberd that you fight with does more harm, for good.',
  ...Object.fromEntries(CHESTPLATES.map(({ item, blurb }) => [item, blurb])),
  ...Object.fromEntries(DYE_ROWS.map(({ item, blurb }) => [item, `Open it where you change how you look, and its colors are yours for good. ${blurb}`])),
  ...Object.fromEntries((['sword', 'halberd', 'spear', 'crossbow', 'longbow'] as const).map((kind) => [`royal_${kind}`, `A good smith makes the finest ${kind} there is by it, at the forge.`])),
  ...Object.fromEntries(JEWELS.map((jewel) => [jewelItem(jewel), `At the forge you set it into a weapon. ${STONE_WORDS[jewel.stone]}`])),
};

const goesInto = (id: ItemId) => RECIPES.filter(({ cost }) => (cost[id] ?? 0) > 0);
const builds = (id: ItemId) => BUILDABLES.some(({ cost }) => (cost[id as keyof typeof cost] ?? 0) > 0);

export function shelfOf(id: ItemId): Shelf {
  if (EDIBLES[id] || UTILITY_POTIONS.includes(id)) return 'food';
  if (TOOLS.includes(id) || WORN.includes(id) || weaponSlotOfItem(id) || id === 'bolt' || id === 'arrow') return 'gear';
  return id !== 'gold' && (goesInto(id).length || builds(id) || id === 'leather' || id.endsWith('_bar')) ? 'stuff' : 'rest';
}

/** of so many that can be made with it, that many are named */
const NAMED = 4;

/** What it is for: a sentence each. (None for a weapon: each of those is one of its own, and crafting/words.ts tells of it.) */
export function usesOf(id: ItemId): string[] {
  const vigour = EDIBLES[id], makes = [...new Set(goesInto(id).map(({ output }) => output))];
  const names = makes.slice(0, makes.length > NAMED + 1 ? NAMED : makes.length).map((output) => goodName(output, 2)), more = makes.length - names.length;
  return [
    vigour && `${capital(consumeVerb(id))} it, and you get ${vigour} vigour back.`,
    id === 'potion_stamina' && 'Drink it, and you have all your stamina back at once.',
    id === 'potion_nightvision' && 'Drink it, and for a minute you see well in the dark.',
    FOR[id],
    id !== 'gold' && builds(id) && 'You build with it.',
    makes.length > 0 && `It goes into ${listed(more ? [...names, `${more} other things`] : names)}.`,
  ].filter((words): words is string => !!words);
}
