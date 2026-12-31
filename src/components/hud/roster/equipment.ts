// What there is in the Armory for somebody to have: helmets, plates, weapons, and what to carry in. Each weapon and each piece of armor
// is one of its own there, and one chooses the very piece. The same rows serve for one of the player's people and for Tam, who has
// actions of his own in the store.
import { rung, type Kind } from '@/game/crafting/designs';
import { METALS } from '@/game/crafting/materials';
import { alike, ARMORY, heldBy, isAlike, type Piece } from '@/game/crafting/pieces';
import { madeOf, nameOf } from '@/game/crafting/words';
import { ITEMS } from '@/game/data/items';
import { CARRIER_ITEM, CARRIERS, DEFENDER_LOADOUTS, LOADOUT_KIND, LOADOUT_REQUIRES } from '@/game/data/villagers';
import type { DefenderLoadout, ItemId, Villager } from '@/game/types';
import type { MarkName } from '@/lib/marks';
import { listed } from '@/lib/words';
import { stockWords, type Choice } from './Choices';

type Stock = Partial<Record<ItemId, number>>;

/** the plainer first, and of those alike the bluntest: a sharp one is not given away for nothing */
const plainer = (a: Piece, b: Piece): number => rung(a.plan) - rung(b.plan) || METALS.indexOf(a.metal) - METALS.indexOf(b.metal) || a.condition - b.condition;
const lying = (pieces: readonly Piece[], kind: Kind): Piece[] => pieces.filter((piece) => piece.kind === kind && piece.at === ARMORY).sort(plainer);

/** The one that they have of a kind, and each that lies in the Armory, those made alike in one row. */
export function each(pieces: readonly Piece[], who: string, kind: Kind, give: (piece: Piece) => void): Choice[] {
  const has = heldBy(pieces, who, kind), others = alike(lying(pieces, kind)).filter(([one]) => !isAlike(one, has));
  const all = [...(has ? [{ one: has, many: 0 }] : []), ...others.map((same) => ({ one: same[0], many: same.length }))].sort((a, b) => plainer(a.one, b.one));
  return all.map(({ one, many }): Choice => {
    const on = one === has, name = nameOf(one), twin = all.some((other) => other.one !== one && nameOf(other.one) === name);
    return { id: one.id, name, mark: ITEMS[kind].mark, on, words: `${stockWords(many, on)}${twin || one.name ? `. ${madeOf(one)}` : ''}`, pick: () => give(one) };
  });
}

/** ...of what one can go without, too */
export function armour(kind: 'helmet' | 'chestplate', pieces: readonly Piece[], who: string, give: (piece: Piece | null) => void): Choice[] {
  const all = each(pieces, who, kind, give);
  return [
    { id: 'none', name: kind === 'helmet' ? 'Bare-headed' : 'No plate', on: !heldBy(pieces, who, kind), pick: () => give(null) },
    ...(all.length ? all : [{ id: kind, name: ITEMS[kind].name, mark: ITEMS[kind].mark, on: false, not: true, words: stockWords(0, false), pick: () => {} }]),
  ];
}

const LOADOUTS: Readonly<Record<DefenderLoadout, { name: string; mark: MarkName }>> = {
  sword_shield: { name: 'Sword and shield', mark: 'sword' }, halberd: { name: 'Halberd', mark: 'halberd' }, bow: { name: 'Crossbow', mark: 'crossbow' },
};
/** What they fight with; the plainest there is of it, for which one it is they choose next. `melee`: only what one strikes with. */
export const weapons = (current: DefenderLoadout | undefined, pieces: readonly Piece[], who: string, give: (loadout: DefenderLoadout | null, piece?: Piece) => void, melee = false): Choice[] => [
  { id: 'none', name: 'Bare hands', mark: 'hand', words: 'Hits much softer', on: !current, pick: () => give(null) },
  ...DEFENDER_LOADOUTS.filter(({ id }) => !melee || id !== 'bow').map(({ id }): Choice => {
    const on = current === id, kinds = Object.keys(LOADOUT_REQUIRES[id]) as Kind[], own = lying(pieces, LOADOUT_KIND[id]);
    const many = kinds.map((kind) => lying(pieces, kind).length + (kind === 'shield' && heldBy(pieces, who, kind) ? 1 : 0)), lacks = kinds.filter((_, i) => !many[i]);
    return {
      ...LOADOUTS[id], id, on, not: lacks.length > 0, words: on || !lacks.length ? stockWords(Math.min(...many), on) : `No ${listed(lacks.map((kind) => ITEMS[kind].name))} in the Armory`,
      pick: () => give(id, own[0]),
    };
  }),
];

export const carriers = (gear: Villager['gear'], armory: Stock, put: (tier: 'basket' | 'cart' | null) => void): Choice[] => [
  { id: 'none', name: 'Bare arms', mark: 'hand', on: !gear?.carrier, pick: () => put(null) },
  ...CARRIERS.map(({ id, label, blurb }): Choice => {
    const item = CARRIER_ITEM[id], stock = armory[item] ?? 0, on = gear?.carrier === id;
    return { id, name: label, mark: ITEMS[item].mark, on, not: !stock, words: `${blurb}. ${stockWords(stock, on)}`, pick: () => put(id) };
  }),
];
