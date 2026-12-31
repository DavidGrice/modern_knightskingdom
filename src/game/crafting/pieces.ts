// Every weapon, shield, helmet and chestplate is one of its own: what it was made of, how worn it is and who has it.
//
// How many of each there are, and where, is still said by the counts that were there before: the satchel's `inventory`, the
// `armory`, what a villager or Tam is armed with and wears. Whoever buys, sells, forges or hands out by the count changes only
// those. Which of them it was is worked out here, in the same step, for the store has one door (gameStore.ts) and every change
// goes through `settled`. So the two never differ. Of those that are counted as the same, the one the player has chosen to use is
// the last to go, and before it what somebody made to their own choice.
import type { CompanionState, ItemId, Villager } from '../types';
import { CHESTPLATE_ITEM, chestplateTierOf } from '../data/armor';
import { MELEE, type MeleeTier } from '../data/melee';
import { loadoutNeeds } from '../data/villagers';
import { isWeapon, type WeaponSlot } from '../data/weapons';
import { COUNTED, itemOf, plansOf, rung, sameMake, standard, usualMetal, type ArmourKind, type Kind, type Making, type Plan } from './designs';
import { ELEMENTS } from './elements';
import { CUTS, STONES } from './jewels';
import { GRIPS, METALS } from './materials';

export interface Piece extends Making {
  /** what the player calls it, if they have given it a name (cleanName) */
  name?: string;
  /** 'm' and a number, the older the lower */
  id: string;
  /** 100 is as good as new, 0 is blunt */
  condition: number;
  /** who has it: SATCHEL (the player), ARMORY, TAM, or the id of the villager */
  at: string;
  /** the player has chosen this one of its kind to use, whatever else they have, and until it is somebody else's */
  chosen?: true;
}

/** the longest name there is room for */
export const LONGEST_NAME = 24;
/** What of `text` can be a name: on one line, no longer than there is room for, and without the braces by which a notice names a key.
 *  Undefined if nothing of it can. */
export function cleanName(text: unknown): string | undefined {
  if (typeof text !== 'string') return undefined;
  const plain = text.normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').replace(/[{}<>]/g, '').trim();
  return [...plain].slice(0, LONGEST_NAME).join('').trim() || undefined;
}

/** a weapon among them */
export type Weapon = Piece & { kind: WeaponSlot };
export const isWeaponPiece = (piece: Piece): piece is Weapon => isWeapon(piece.kind);
/** how it was made, without which of them it is */
export const designOf = <K extends Kind>({ kind, plan, metal, grip, jewels, element }: Making & { kind: K }): Making & { kind: K } => ({ kind, plan, metal, grip, jewels, ...(element && { element }) });

export const SATCHEL = 'satchel', ARMORY = 'armory', TAM = 'tam';

/** Of more of the same in one place, the rest are only counted. (Nobody has so many; a broken save may say so.) */
const MOST = 1000;

type Stock = Partial<Record<ItemId, number>>;

/** all that says who has how many */
export interface Owned {
  inventory: Stock;
  armory: Stock;
  villagers: readonly Villager[];
  companion: CompanionState;
  /** (of a weapon: that of the one in hand, for those who ask by its kind. data/wear.ts) */
  durability: Stock;
  pieces: readonly Piece[];
}
const OWNED = ['inventory', 'armory', 'villagers', 'companion', 'durability', 'pieces'] as const satisfies readonly (keyof Owned)[];

const age = ({ id }: Piece) => Number(id.slice(1));
/** how much of somebody's own choice is in it (an element more than any one jewel, for that can be taken out again; and a name more than all else) */
const choice = ({ kind, plan, metal, grip, jewels, element, name }: Piece) => (
  jewels.reduce((sum, { cut }) => sum + CUTS.indexOf(cut) + 1, 0) + Number(metal !== usualMetal(kind, plan)) + Number(grip !== 'plain') + (element ? CUTS.length + 1 : 0) + (name ? 100 : 0)
);

/** the chosen one of two before the other, or the finer, or the one with more in it */
const better = (a: Piece, b: Piece): number => Number(!!b.chosen) - Number(!!a.chosen) || rung(b.plan) - rung(a.plan) || choice(b) - choice(a);
/** Which of two one would rather have in hand: the better; then one that is not blunt; then the older. */
const rather = (a: Piece, b: Piece): number => better(a, b) || Number(b.condition > 0) - Number(a.condition > 0) || age(a) - age(b);
/** Which of two is the last to go: the better; then the sharper; then the older. */
const dearer = (a: Piece, b: Piece): number => better(a, b) || b.condition - a.condition || age(a) - age(b);

/** The one of a kind that the player uses; null if there is none in the satchel. */
export function inHand<K extends Kind>(pieces: readonly Piece[], kind: K): (Piece & { kind: K }) | null {
  const own = pieces.filter((piece): piece is Piece & { kind: K } => piece.kind === kind && piece.at === SATCHEL);
  return own.length < 2 ? own[0] ?? null : own.sort(rather)[0];
}

/** What somebody else has of a kind, a guard or Tam: they have one at the most. */
export const heldBy = <K extends Kind>(pieces: readonly Piece[], who: string, kind: K): (Piece & { kind: K }) | null => (
  pieces.find((piece): piece is Piece & { kind: K } => piece.kind === kind && piece.at === who) ?? null
);

/** What somebody has on against a blow: the player what they have chosen, or the finest. */
export const suitOf = (pieces: readonly Piece[], who = SATCHEL): Readonly<Record<ArmourKind, (Piece & { kind: ArmourKind }) | null>> => {
  const has = <K extends ArmourKind>(kind: K) => (who === SATCHEL ? inHand(pieces, kind) : heldBy(pieces, who, kind));
  return { shield: has('shield'), helmet: has('helmet'), chestplate: has('chestplate') };
};

/** The one with that id out of the Armory in the hands of `who`, and back there what they had of its kind. (The counts that go with
 *  that are for whoever calls this: where both are counted as the same, there are none.) */
export function handed(pieces: readonly Piece[], id: string, who: string): readonly Piece[] {
  const given = pieces.find((piece) => piece.id === id && piece.at === ARMORY), had = given && heldBy(pieces, who, given.kind);
  return given ? pieces.map((piece) => (piece === given ? { ...piece, at: who } : piece === had ? { ...piece, at: ARMORY } : piece)) : pieces;
}

/** whether nobody could tell the two apart: they are made alike, and neither has a name that the other has not */
export const isAlike = (one: Piece, other: Piece | null): boolean => sameMake(one, other) && one.name === other?.name;
/** All of them put together with those that are like them, whoever has them. */
export function alike(pieces: readonly Piece[]): Piece[][] {
  const all: Piece[][] = [];
  for (const piece of pieces) {
    const same = all.find(([one]) => isAlike(one, piece));
    if (same) same.push(piece);
    else all.push([piece]);
  }
  return all;
}

const youngest = (pieces: readonly Piece[]): number => pieces.reduce((most, piece) => Math.max(most, age(piece)), 0);
/** the id of the next one */
export const newId = (pieces: readonly Piece[]): string => `m${youngest(pieces) + 1}`;

/** what somebody has on them, as counts */
function carriedBy({ loadout, loadoutTier, gear }: Pick<Villager, 'loadout' | 'gear'> & { loadoutTier?: MeleeTier }): Stock {
  const plate = chestplateTierOf(gear);
  return { ...(loadout && loadoutNeeds(loadout, loadoutTier)), ...(gear?.helmet && { helmet: 1 }), ...(plate && { [CHESTPLATE_ITEM[plate]]: 1 }) };
}

/** `pieces`, brought to what the counts say. A thing that is one too many where it was goes to where one is lacking, those with
 *  the most in them first. Only then is anything made, as the forge always makes it, or gone. */
function fitted({ pieces, inventory, armory, villagers, companion }: Owned): readonly Piece[] {
  const held = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const where = `${piece.at} ${itemOf(piece)}`, there = held.get(where);
    if (there) there.push(piece);
    else held.set(where, [piece]);
  }
  const spare: Piece[] = [], lacking: { at: string; item: ItemId; kind: Kind; plan: Plan }[] = [];
  const places: [string, Stock][] = [[SATCHEL, inventory], [ARMORY, armory], ...villagers.map((v): [string, Stock] => [v.id, carriedBy(v)]), [TAM, carriedBy(companion)]];
  for (const [at, stock] of places) {
    for (const [item, kind, plan] of COUNTED) {
      const many = Math.min(MOST, Math.max(0, Math.floor(stock[item] ?? 0))), here = held.get(`${at} ${item}`) ?? [];
      held.delete(`${at} ${item}`);
      if (here.length > many) spare.push(...here.sort(dearer).slice(many));
      for (let n = here.length; n < many; n++) lacking.push({ at, item, kind, plan });
    }
  }
  for (const left of held.values()) spare.push(...left); // whoever had them is not there any more
  if (!spare.length && !lacking.length) return pieces;

  const all = new Map(pieces.map((piece) => [piece.id, piece]));
  let last = youngest(pieces);
  spare.sort(dearer);
  const still = lacking.filter(({ at, item }) => {
    const i = spare.findIndex((piece) => itemOf(piece) === item), moved = i < 0 ? undefined : spare.splice(i, 1)[0];
    if (moved) {
      const { chosen: _, ...it } = moved; // (chosen by the player, for the player)
      all.set(moved.id, { ...it, at });
    }
    return !moved;
  });
  for (const { at, kind, plan } of still) {
    last++;
    all.set(`m${last}`, { ...standard(kind, plan), id: `m${last}`, condition: 100, at });
  }
  for (const { id } of spare) all.delete(id);
  return [...all.values()];
}

/** `patch`, a change to `was`, with what it means for the pieces. */
export function settled<S extends Owned>(was: S, patch: Partial<S>): Partial<S> {
  const is = { ...was, ...patch };
  if (OWNED.every((field) => is[field] === was[field])) return patch;
  let { durability } = is, pieces = fitted(is);
  const told = durability !== was.durability;
  for (const kind of Object.keys(MELEE) as (keyof typeof MELEE)[]) {
    const hand = inHand(pieces, kind), said = durability[kind] ?? 100;
    if (!hand) continue;
    // whoever wears or mends "the sword" means the one in hand
    if (told && hand.condition !== said) pieces = pieces.map((piece) => (piece === hand ? { ...piece, condition: said } : piece));
    const { condition } = inHand(pieces, kind)!;
    if (condition !== said) durability = { ...durability, [kind]: condition };
  }
  return pieces === is.pieces && durability === is.durability ? patch : { ...patch, pieces, durability };
}

const isOneOf = (all: readonly unknown[], it: unknown): boolean => all.includes(it);
const ALL_KINDS = [...new Set(COUNTED.map(([, kind]) => kind))];

/** What is whole of the pieces in a save, each once. For whatever is missing `settled` makes others by the counts, so a save
 *  that is broken here costs what was special about a sword, and never the sword or the game. */
export function wholePieces(saved: unknown): Piece[] {
  if (!Array.isArray(saved)) return [];
  const seen = new Set<string>();
  return saved.filter((it: Partial<Piece> | null): it is Piece => {
    const whole = !!it && typeof it.id === 'string' && /^m\d+$/.test(it.id) && !seen.has(it.id) && typeof it.at === 'string'
      && Number.isFinite(it.condition) && isOneOf(ALL_KINDS, it.kind) && isOneOf(plansOf(it.kind!), it.plan)
      && isOneOf(METALS, it.metal) && isOneOf(GRIPS, it.grip)
      && Array.isArray(it.jewels) && it.jewels.every((jewel) => isOneOf(STONES, jewel?.stone) && isOneOf(CUTS, jewel?.cut))
      && (it.element === undefined || (isOneOf(ELEMENTS, it.element) && isWeapon(it.kind!)))
      && (it.chosen === undefined || it.chosen === true);
    if (whole) seen.add(it.id!);
    return whole;
  }).map((it) => {
    const { name, ...rest } = it, clean = cleanName(name);
    return clean === name ? it : { ...rest, ...(clean && { name: clean }) };
  });
}
