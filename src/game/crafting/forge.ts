// What the forge can make: what goes into a weapon or a piece of armor, what it takes to make one over into another, what comes back when it is
// melted down, and why a smith cannot make it if they cannot. It is all worked out here from what they have and know; it is
// done in store/slices/forgeSlice.ts.
import type { ItemId, SkillId } from '../types';
import { goodName, ITEMS } from '../data/items';
import { levelFromXp } from '../data/ranks';
import { MELEE_TIER_ORDER } from '../data/melee';
import { isMeleeSlot, isWeapon } from '../data/weapons';
import { missingText } from '../repair';
import { aName, counted } from '@/lib/words';
import { PLANS, isArms, itemOf, plansOf, rung, sameMake, seatsIn, type Kind, type Making, type Plan } from './designs';
import { royalFor } from './drawings';
import { ELEMENTS, OF_ELEMENT, type Element } from './elements';
import { CUTS, JEWELS, jewelItem, jewelName, type Cut, type Jewel } from './jewels';
import type { Piece } from './pieces';
import { GRIPS, METALS, OF_GRIP, OF_METAL, type Grip, type Metal } from './materials';

export type Stock = Partial<Record<ItemId, number>>;

type Parts = readonly [bars: number, planks: number, logs?: number];
/** Bars of metal, planks and logs for each, by its drawing. For a sword and a halberd up to the crested ones, and for armor, it is
 *  what the forge has always asked for, all the rungs up to it together (forge.test.ts); the rest goes on from there. */
const PARTS: Readonly<Record<Kind, Readonly<Partial<Record<Plan, Parts>>>>> = {
  sword: { base: [3, 1], forged: [6, 2], crested: [11, 4], legendary: [16, 6] },
  halberd: { base: [4, 3], forged: [8, 6], crested: [14, 11], legendary: [20, 16] },
  spear: { base: [2, 3], forged: [4, 5], crested: [7, 8], legendary: [10, 11] },
  crossbow: { base: [1, 3], forged: [2, 5], crested: [4, 8], legendary: [6, 11] },
  longbow: { base: [0, 4, 2], forged: [1, 6, 2], crested: [2, 8, 2], legendary: [3, 10, 2] },
  shield: { base: [2, 2] },
  helmet: { base: [2, 1] },
  chestplate: { base: [4, 1], forged: [8, 2], crested: [14, 4] },
};
/** (nothing for a drawing that there is not: plansOf) */
const partsOf = ({ kind, plan }: Pick<Making, 'kind' | 'plan'>): Parts => PARTS[kind][plan] ?? [0, 0];

/** what a bar of each metal is, and how much of it (gold comes as coins, and steel is blued over a second fire) */
const BAR: Readonly<Record<Metal, { item: ItemId; each: number; logs?: number }>> = {
  iron: { item: 'iron_bar', each: 1 },
  steel: { item: 'steel_bar', each: 1 },
  blued: { item: 'steel_bar', each: 1, logs: 1 },
  silver: { item: 'silver_bar', each: 1 },
  gold: { item: 'gold', each: 15 },
  black: { item: 'black_bar', each: 1 },
  star: { item: 'star_bar', each: 1 },
};
const WRAP: Readonly<Record<Grip, Stock>> = { plain: {}, leather: { leather: 1 }, ash: { wood: 2 }, oak: { plank: 2 } };

/** the share of each thing in a weapon that can be got out of it again: half the metal, every jewel, and nothing of the rest */
const COMES_BACK: ReadonlyMap<string, number> = new Map([
  ...Object.values(BAR).map(({ item }) => [item, 0.5] as const), ...JEWELS.map((jewel) => [jewelItem(jewel), 1] as const),
]);

/** how good a smith has to be for each drawing, and how much one learns by it */
const TAKES_LEVEL: Readonly<Record<Plan, number>> = { base: 0, forged: 0, crested: 0, legendary: 5 }, QUENCHES_FROM = 3;
const TEACHES: Readonly<Record<Plan, number>> = { base: 1, forged: 1.5, crested: 1.5, legendary: 2 };
/** ...for each bar of metal that is worked, and each plank; and by quenching */
const BY_BAR = 12, BY_PLANK = 4, BY_ELEMENT = 40;

/** of two alike a finer one is cut */
export const INTO_ONE = 2;
/** the cut that two of `cut` make one of; null for the finest */
export const finerThan = (cut: Cut): Cut | null => CUTS[CUTS.indexOf(cut) + 1] ?? null;

const entries = (stock: Stock) => Object.entries(stock) as [ItemId, number][];

/** `stock` with so much more of each thing (or less) */
export function plus(stock: Stock, more: Stock, times = 1): Stock {
  const sum = { ...stock };
  for (const [item, many] of entries(more)) sum[item] = (sum[item] ?? 0) + many * times;
  return sum;
}

/** the bars in it: at least one of any metal that somebody chose */
export const barsIn = (it: Making): number => Math.max(it.metal === 'iron' ? 0 : 1, partsOf(it)[0]);

/** All that is in it. (But not what its element took: that is ground to dust, and nobody gets it out again.) */
export function stuffOf(design: Making): Stock {
  const [, planks, logs = 0] = partsOf(design), bars = barsIn(design), bar = BAR[design.metal];
  const stuff = [WRAP[design.grip], ...design.jewels.map((jewel) => ({ [jewelItem(jewel)]: 1 }))]
    .reduce<Stock>((sum, more) => plus(sum, more), plus({ [bar.item]: bars * bar.each, plank: planks }, { wood: logs + bars * (bar.logs ?? 0) }));
  return Object.fromEntries(entries(stuff).filter(([, many]) => many > 0));
}

export interface Work {
  /** what it takes, besides the weapon that it is made of */
  takes: Stock;
  /** what is left over for the smith to keep */
  leaves: Stock;
}

/** Whether it is quenched for its element. (One that has it already is not, and to be rid of one takes nothing.) */
const isQuenched = (from: Making | null, to: Making): to is Making & { element: Element } => !!to.element && to.element !== from?.element;

/** What it takes to make `to` out of `from` (null: from nothing), and what is left over (`to` null: `from` is melted down). */
export function workOn(from: Making | null, to: Making | null): Work {
  const takes: Stock = {}, leaves: Stock = {}, dust = to && isQuenched(from, to) ? OF_ELEMENT[to.element].takes : {};
  for (const [item, many] of entries(plus(plus(to ? stuffOf(to) : {}, dust), from ? stuffOf(from) : {}, -1))) {
    const back = Math.floor(-many * (COMES_BACK.get(item) ?? 0));
    if (many > 0) takes[item] = many;
    else if (back > 0) leaves[item] = back;
  }
  return { takes, leaves };
}

/** What a lucky hand has left over of the metal that some work takes: a quarter of it. (Half comes back when a weapon is melted
 *  down. If a sure hand kept the other half, it would work for nothing.) */
export function sparedOf({ takes }: Work): Stock {
  const metals = new Set(Object.values(BAR).map(({ item }) => item));
  return Object.fromEntries(entries(takes).map(([item, many]) => [item, metals.has(item) ? Math.floor(many / 4) : 0] as const).filter(([, many]) => many > 0));
}

/** the bars that go into the fire for it: those that are in it already do not count, if they are of that metal */
const barsWorked = (from: Making | null, to: Making): number => (
  Math.max(0, barsIn(to) - (from && BAR[from.metal].item === BAR[to.metal].item ? barsIn(from) : 0))
);

/** Whether it goes through the fire, and so comes out sharp. (Bluing, a new grip and a jewel leave the edge as it was.) */
export const isForged = (from: Making | null, to: Making): boolean => !from || from.plan !== to.plan || barsWorked(from, to) > 0 || isQuenched(from, to);

/** How sharp it is when it is done, from 0 to 100. */
export const sharpAfter = (from: Piece | null, to: Making): number => (!from || isForged(from, to) ? 100 : from.condition);

/** What a smith learns by it: by all that is new, and by what a finer drawing adds. (Not by another metal: whoever changed it to
 *  and fro would be a master in a day.) */
export function learnedBy(from: Making | null, to: Making): number {
  const [bars, planks] = [0, 1].map((i) => partsOf(to)[i]! - (from ? partsOf(from)[i]! : 0));
  return Math.round((BY_BAR * bars + BY_PLANK * planks) * TEACHES[to.plan]) + (isQuenched(from, to) ? BY_ELEMENT : 0);
}

/** What it counts as for a quest that asks for something to be made: whoever strikes a crested sword from nothing has made a
 *  plain one and a forged one on the way. */
export function countsAs(from: Making | null, to: Making): ItemId[] {
  const rungs = MELEE_TIER_ORDER.slice(from ? rung(from.plan) + 1 : 0, rung(to.plan) + 1).map((plan) => itemOf({ kind: to.kind, plan }));
  return [...new Set(rungs)].filter((item) => !from || item !== itemOf(from));
}

/** whoever works at the forge: what they have, have learned, and how good they are */
export interface Smith {
  inventory: Stock;
  unlocks: readonly string[];
  xp: Record<SkillId, number>;
}

const NO_SMITH = 'You have yet to learn smithing.';
function tooHard(takes: number, { xp }: Smith): string | null {
  const level = levelFromXp(xp.smithing);
  return level < takes ? `That is work for a smith of level ${takes}, and you are at level ${level}.` : null;
}

/** Why they cannot work by that drawing; null if they can. */
function whyNotBy({ kind, plan }: Pick<Making, 'kind' | 'plan'>, smith: Smith): string | null {
  if (!smith.unlocks.includes('smithing')) return NO_SMITH;
  if (plan === 'legendary' && isWeapon(kind) && !smith.inventory[royalFor(kind)]) return `You need ${aName(ITEMS[royalFor(kind)].name)} for that.`;
  return tooHard(TAKES_LEVEL[plan], smith);
}

/** ...and why they cannot quench it for an element */
const whyNotQuench = (smith: Smith): string | null => (smith.unlocks.includes('smithing') ? tooHard(QUENCHES_FROM, smith) : NO_SMITH);

const FINER = 'It is finer than that already.';

/** Why they cannot make `to`, or make `from` over into it; null if they can. */
export function whyNot(from: Making | null, to: Making, smith: Smith): string | null {
  if (!plansOf(to.kind).includes(to.plan)) return `There is no such drawing of ${aName(ITEMS[to.kind].name)}.`;
  if (from && from.kind !== to.kind) return `No smith makes ${goodName(to.kind, 2)} out of ${goodName(from.kind, 2)}.`;
  if (from && rung(to.plan) < rung(from.plan)) return FINER;
  if (sameMake(from, to)) return 'It is made like that already.';
  const by = whyNotBy(to, smith) ?? (isQuenched(from, to) ? whyNotQuench(smith) : null), seats = seatsIn(to);
  if (by) return by;
  if (to.jewels.length > seats) return seats ? `There is only room in it for ${counted(seats, 'jewel')}.` : 'There is no room in it for a jewel.';
  const { takes } = workOn(from, to), missing = missingText(takes, smith.inventory);
  const kinds = entries(takes).filter(([item, many]) => many > (smith.inventory[item] ?? 0)).length;
  if (kinds > 3) return `You still need ${kinds} of the things that it takes.`; // (which they are the window shows)
  return missing ? `You need ${missing}.` : null;
}

/** All that a window of the forge has to say of a weapon that somebody is deciding on. */
export interface Offer {
  /** `not`: why they cannot work by it, if they cannot; `less`: it is plainer than the one they would make over */
  plans: { it: Plan; name: string; seats: number; says: string; not: string | null; less: boolean }[];
  /** ...each with what they have of the stuff it is made of, and what it is like in this */
  metals: { it: Metal; name: string; has: Stock }[];
  /** (none of these three for armor) */
  grips: { it: Grip; name: string; has: Stock }[];
  /** every jewel there is, and how many of it they have besides those that are in the weapon already */
  jewels: { it: Jewel; name: string; have: number }[];
  elements: { it: Element; name: string; not: string | null }[];
  /** how many jewels there is room for in it */
  seats: number;
  /** what it takes, and what is left over for them to keep */
  work: Work;
  /** why it cannot be made as it is now, if it cannot */
  not: string | null;
}

/** ...of `to`, made of `from` or from nothing. */
export function offerFor(from: Making | null, to: Making, smith: Smith): Offer {
  const work = workOn(from, to), have = (item: ItemId) => smith.inventory[item] ?? 0, arms = isArms(to);
  return {
    plans: plansOf(to.kind).map((plan) => {
      const less = !!from && rung(plan) < rung(from.plan), seats = seatsIn({ kind: to.kind, plan, metal: to.metal });
      return { it: plan, name: PLANS[plan].drawing, seats, says: !arms ? ITEMS[itemOf({ kind: to.kind, plan })].name : seats ? `Room for ${counted(seats, 'jewel')}` : 'No room for a jewel', not: less ? FINER : whyNotBy({ kind: to.kind, plan }, smith), less };
    }),
    metals: METALS.map((metal) => ({ it: metal, name: OF_METAL[metal].name, has: { [BAR[metal].item]: have(BAR[metal].item) } })),
    // (leather saves the arm that strikes, and a shot takes nothing out of anybody)
    grips: GRIPS.filter((grip) => arms && (grip !== 'leather' || isMeleeSlot(to.kind))).map((grip) => ({ it: grip, name: OF_GRIP[grip].name, has: Object.fromEntries(entries(WRAP[grip]).map(([item]) => [item, have(item)])) })),
    jewels: (arms ? JEWELS : []).map((jewel) => {
      const item = jewelItem(jewel);
      return { it: jewel, name: jewelName(jewel), have: Math.max(0, have(item) - (work.takes[item] ?? 0) + (work.leaves[item] ?? 0)) };
    }),
    elements: (arms ? ELEMENTS : []).map((element) => {
      const { name, takes: dust } = OF_ELEMENT[element], like = { ...to, element }, { takes } = workOn(from, like);
      // (a jewel that is to be set into it cannot be ground as well)
      const lacks = isQuenched(from, like) && missingText(Object.fromEntries(entries(takes).filter(([item]) => item in dust)), smith.inventory);
      return { it: element, name, not: isQuenched(from, like) ? whyNotQuench(smith) ?? (lacks ? `You need ${lacks}.` : null) : null };
    }),
    seats: seatsIn(to),
    work,
    not: whyNot(from, to, smith),
  };
}
