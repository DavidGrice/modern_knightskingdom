// A weapon in words: what it is called, what it is made of, and what each of its numbers means to whoever fights with it;
// and what a change to it would do. The windows of the forge and the satchel say no number of their own.
import { ITEMS } from '../data/items';
import { isMeleeSlot, type WeaponSlot } from '../data/weapons';
import { aName, capital, counted, listed, several } from '@/lib/words';
import { percent } from '@/lib/math';
import { isArms, itemOf, PLANS, seatsIn, usualMetal, type ArmourKind, type Kind, type Making } from './designs';
import { LEAPS, OF_ELEMENT, VENOM_FOR, WOUNDED } from './elements';
import { BURNS_FOR, CUTS, OF_STONE, SLOWS_FOR, STONES, jewelName, type Stone } from './jewels';
import { guardOf, softens, type Worn } from './guard';
import { GUARDS, OF_GRIP, OF_METAL, type Guard, type Metal } from './materials';
import { numbersOf, RUNE, type Numbers } from './numbers';
import type { Wielded } from './allies';
import type { Piece, Weapon } from './pieces';

const KINDS: Readonly<Record<WeaponSlot, {
  name: string;
  /** what the hand has hold of; how one says what does the harm, what of it is made of metal, and what of it has its element */
  grip: string;
  blow: string;
  metal: string;
  quenched: string;
}>> = {
  sword: { name: 'Sword', grip: 'grip', blow: 'blow', metal: '', quenched: 'its blade' },
  halberd: { name: 'Halberd', grip: 'shaft', blow: 'blow', metal: '', quenched: 'its blade' },
  spear: { name: 'Spear', grip: 'shaft', blow: 'thrust', metal: '', quenched: 'its blade' },
  crossbow: { name: 'Crossbow', grip: 'stock', blow: 'bolt', metal: ' for its bow and the heads of its bolts', quenched: 'the heads of its bolts' },
  longbow: { name: 'Longbow', grip: 'stave', blow: 'arrow', metal: ' for its tips and the heads of its arrows', quenched: 'the heads of its arrows' },
};

/** the same of armor */
const WORN: Readonly<Record<ArmourKind, { name: string; metal: string }>> = {
  shield: { name: 'Shield', metal: ' for its rim and its back' }, helmet: { name: 'Helm', metal: '' }, chestplate: { name: 'Chestplate', metal: '' },
};

/** what the hand has hold of: a "grip", or a "shaft" */
export const gripOf = (kind: WeaponSlot): string => KINDS[kind].grip;
/** where its element is: "its blade", or "the heads of its bolts" */
export const quenchedIn = (kind: WeaponSlot): string => KINDS[kind].quenched;

/** but for its element */
const isStandard = ({ kind, plan, metal, grip, jewels }: Making): boolean => (
  metal === usualMetal(kind, plan) && grip === 'plain' && !jewels.length
);

/** something that was made, and that somebody may have given a name of its own */
type Called = Making & Pick<Piece, 'name'>;

/** What it is called: by the name that somebody has given it, or else what the forge has always made keeps the name it has. */
export function nameOf(design: Called): string {
  if (design.name) return design.name;
  const usual = isStandard(design), { element } = design;
  if (!isArms(design)) return usual ? ITEMS[itemOf(design)].name : [PLANS[design.plan].name, OF_METAL[design.metal].name, WORN[design.kind as ArmourKind].name].filter(Boolean).join(' ');
  if (usual && design.plan === 'base' && !element) return ITEMS[design.kind].name;
  const many = (stone: (typeof STONES)[number]) => design.jewels.filter((jewel) => jewel.stone === stone).length;
  // (of as many of each, the first that was set)
  const most = design.jewels.length ? design.jewels.reduce((best, jewel) => (many(jewel.stone) > many(best.stone) ? jewel : best)).stone : null;
  const called = element && OF_ELEMENT[element].called, epithet = most && OF_STONE[most].epithet;
  return [PLANS[design.plan].name, !usual && OF_METAL[design.metal].name, called, KINDS[design.kind].name,
    epithet !== `of ${called}` && epithet, // (no Frost Sword of Frost)
  ].filter(Boolean).join(' ');
}

/** ...with its article, of which a name has none: "a Forged Sword", "Lionheart" */
export const aNameOf = (it: Called): string => it.name ?? aName(nameOf(it));
export const theNameOf = (it: Called): string => it.name ?? `the ${nameOf(it)}`;

/** "two clear rubies and a perfect diamond" */
function jewelsIn({ jewels }: Making): string {
  const kinds = new Map<string, number>();
  for (const jewel of jewels) kinds.set(jewelName(jewel), (kinds.get(jewelName(jewel)) ?? 0) + 1);
  return listed([...kinds].map(([kind, many]) => {
    const one = kind.toLowerCase();
    return many === 1 ? aName(one) : `${many === 2 ? 'two' : 'three'} ${several(one)}`;
  }));
}

/** What it is made of, in a sentence; and before that what it is, if its name does not say so. */
export function madeOf({ name, ...design }: Called): string {
  const { metal, grip, plan, kind, element } = design, words = isArms(design) ? KINDS[design.kind] : { ...WORN[kind as ArmourKind], grip: '', quenched: '' };
  return (name ? `${capital(aName(nameOf(design)))}. ` : '') + [
    `${capital(OF_METAL[metal].name.toLowerCase())}${words.metal}`,
    grip !== 'plain' && `with ${aName(`${OF_GRIP[grip].name.toLowerCase()} ${words.grip}`)}`,
    design.jewels.length > 0 && `set with ${jewelsIn(design)}`,
    element && `with ${OF_ELEMENT[element].name.toLowerCase()} in ${words.quenched}`,
    plan !== 'base' && `made by a ${PLANS[plan].drawing.toLowerCase()}`,
  ].filter(Boolean).join(', ') + '.';
}

/** to a tenth, or to a hundredth: 3.5, 0.48 */
const tenth = (n: number) => Math.round(n * 10) / 10, hundredth = (n: number) => Math.round(n * 100) / 100;
/** How many blows more a weapon is sharp for, to the nearest five as long as it is not nearly blunt (a use takes 2 of 100:
 *  data/derivedStats.ts). None for what never goes blunt, a crossbow or a longbow. */
function sharpFor(n: Numbers, condition: number): number {
  const blows = n.stamina ? condition / 2 / n.wear : 0;
  return blows < 7.5 ? Math.ceil(blows) : Math.round(blows / 5) * 5;
}

interface Reading {
  name: string;
  of: (n: Numbers, condition: number) => number;
  shown: (value: number) => string;
  /** what it is a number of, after it: " blows" */
  unit?: string;
  /** whether less of it is better */
  less?: boolean;
  /** whether it is the same in the hands of somebody else (allies.ts) */
  theirs?: true;
  /** the same in a sentence; null where there is nothing to say */
  says: (n: Numbers, blow: string, condition: number) => string | null;
}

/** every number of a weapon that a metal, a grip, a jewel or an element can change */
const READINGS: readonly Reading[] = [
  {
    name: 'Harm', of: (n) => n.dmg, shown: (v) => String(tenth(v)),
    says: (n, blow) => (n.snap === n.dmg ? `${capital(aName(blow))} does ${tenth(n.dmg)} harm.`
      : `${capital(aName(blow))} does ${tenth(n.snap)} harm when you let go at once, and ${tenth(n.dmg)} at full draw.`),
  },
  { name: 'Time between', of: (n) => n.cd, shown: (v) => String(hundredth(v)), unit: ' s', less: true, says: (n) => `You are ready for the next after ${counted(hundredth(n.cd), 'second')}.` },
  { name: 'Stamina', of: (n) => n.stamina, shown: (v) => String(tenth(v)), less: true, says: (n, blow) => (n.stamina ? `Each ${blow} takes ${tenth(n.stamina)} stamina.` : null) },
  {
    name: 'Stays sharp for', of: sharpFor, shown: String, unit: ' blows',
    says: (n, blow, condition) => {
      const blows = sharpFor(n, condition);
      return blows ? `It stays sharp for about ${counted(blows, condition < 100 ? `more ${blow}` : blow)}.` : null;
    },
  },
  { name: 'Against the dead', theirs: true, of: (n) => n.undead, shown: (v) => percent(v - 1), unit: ' more', says: (n) => (n.undead > 1 ? `It does ${percent(n.undead - 1)} more harm to the dead.` : null) },
  { name: 'Through a shield', of: (n) => n.pierce, shown: percent, says: (n) => (n.pierce ? `A shield keeps off ${percent(n.pierce)} less of it.` : null) },
  { name: 'Fire', theirs: true, of: (n) => n.burn, shown: percent, says: (n, blow) => (n.burn ? `It sets them alight: ${percent(n.burn)} of each ${blow} over again, in ${BURNS_FOR} seconds.` : null) },
  { name: 'Frost', theirs: true, of: (n) => n.slow, shown: percent, says: (n) => (n.slow ? `It slows them by ${percent(n.slow)} for ${SLOWS_FOR} seconds, their feet and their next blow.` : null) },
  { name: 'Venom', theirs: true, of: (n) => n.venom, shown: percent, says: (n, blow) => (n.venom ? `Its venom does ${percent(n.venom)} of each ${blow} over again, in ${VENOM_FOR} seconds. Another ${blow} only has it begin anew, and the dead do not mind it.` : null) },
  { name: 'To the next foe', theirs: true, of: (n) => n.leap, shown: percent, says: (n, blow) => (n.leap ? `Its lightning leaps on to the next foe within ${LEAPS} meters, with ${percent(n.leap)} of the ${blow}.` : null) },
  { name: 'To the wounded', theirs: true, of: (n) => n.grim, shown: percent, unit: ' more', says: (n) => (n.grim ? `It does ${percent(n.grim)} more harm to whoever has less than ${percent(WOUNDED)} of their health left.` : null) },
  { name: 'Health back', of: (n) => n.heal, shown: (v) => String(hundredth(v)), says: (n, blow) => (n.heal ? `You get a point of health back for every ${Math.round(1 / n.heal)} ${blow}s that land.` : null) },
];

/** what a jewel does, by how it is cut: "4%, 6% or 8%" */
const byCut = (stone: Stone, shown: (much: number) => string): string => {
  const [flawed, clear, perfect] = CUTS.map((cut) => shown(OF_STONE[stone].by[cut]));
  return `${flawed}, ${clear} or ${perfect}`;
};
/** What each of the four does in a weapon, for a flawed, a clear and a perfect one. */
export const STONE_WORDS: Readonly<Record<Stone, string>> = {
  ruby: `It sets whoever it strikes alight, for ${byCut('ruby', percent)} of the blow over again.`,
  sapphire: `It slows whoever it strikes by ${byCut('sapphire', percent)}.`,
  emerald: `A hundred blows that land give you ${byCut('emerald', (much) => String(Math.round(much * 100)))} health back.`,
  diamond: `A shield keeps off ${byCut('diamond', percent)} less of each blow.`,
};

/** What an enchantment does (one is for every sword, or every halberd, that one has). */
export const RUNE_WORDS = `With one of these every sword, or every halberd, that you fight with does ${percent(RUNE - 1)} more harm, however it was made.`;

/** How sharp it is just now; null for what never goes blunt. */
export const edgeOf = ({ kind, condition }: Piece): string | null => (
  !isMeleeSlot(kind as WeaponSlot) ? null : condition <= 0 ? 'blunt' : condition < 100 ? `${Math.round(condition)}% sharp` : 'sharp'
);

/** How it is at the moment (from 0, blunt, to 100), and whether it is enchanted. */
interface State { condition?: number; rune?: boolean }

export interface Description {
  name: string;
  /** what it is made of */
  made: string;
  /** what it does, a sentence each */
  does: string[];
}

/** what a metal is like in a weapon, or to wear */
export const metalWords = (metal: Metal, kind: Kind): string => (kind in WORN ? OF_METAL[metal].worn : OF_METAL[metal]).says;

/** what armor can do, each in a word, and what it takes something off */
const GUARDING: Readonly<Record<keyof Guard, { name: string; off: string }>> = {
  blows: { name: 'By hand', off: 'off whatever strikes by hand' },
  shots: { name: 'Bolts and arrows', off: 'off a bolt or an arrow' },
  spells: { name: 'Spells', off: 'off a spell' },
  dead: { name: 'The dead', off: 'off whatever the dead do' },
  effort: { name: 'Stamina for a block or a roll', off: 'off the stamina of a block or a roll' },
};
const protects = (it: Making): string[] => {
  const guard = guardOf([it as Worn]), all = softens(it as Worn);
  return [
    it.kind === 'shield' && 'Held up, it takes three quarters of a blow.',
    all > 0 && `It takes ${percent(all)} off every blow.`,
    ...GUARDS.map((what) => guard[what] > 0 && (what === 'effort' ? `A block or a roll takes ${percent(guard[what])} less stamina.` : `It takes ${percent(guard[what])} more ${GUARDING[what].off}.`)),
  ].filter((words): words is string => !!words);
};

export function describe(design: Called, state: State = {}): Description {
  if (!isArms(design)) return { name: nameOf(design), made: madeOf(design), does: protects(design) };
  const numbers = numbersOf(design, state), { condition = 100 } = state, { blow } = KINDS[design.kind];
  const free = seatsIn(design) - design.jewels.length;
  return {
    name: nameOf(design),
    made: madeOf(design),
    does: [
      ...READINGS.map(({ says }) => says(numbers, blow, condition)),
      condition <= 0 ? 'It is blunt, and does half of what it could.' : null,
      free > 0 ? `There is room in it for ${counted(free, 'jewel')}.` : null,
    ].filter((line) => line !== null),
  };
}

/** What the very things that somebody else has do for them, a guard or Tam: how a weapon does beside one of
 *  iron, and what the metal of their armor keeps off. Nothing, if there is nothing to say of it. */
export function forThem(weapon: Weapon | null, wields: Wielded | null, suit: readonly (Making | null)[]): string[] {
  const guard = guardOf(suit.map((it) => it as Worn | null)), { times, pace } = wields ?? { times: 1, pace: 1 };
  const by = (much: number, more: string, less: string) => (percent(Math.abs(much - 1)) === '0%' ? null : `${percent(Math.abs(much - 1))} ${much > 1 ? more : less}`);
  const harm = by(times, 'harder', 'softer'), soon = by(1 / pace, 'more often', 'less often'), blows = weapon && `${KINDS[weapon.kind].blow}s`;
  return [
    (harm || soon) && `Beside one of iron its ${blows} ${[harm && `are ${harm}`, soon && `come ${soon}`].filter(Boolean).join(' and ')}.`,
    ...(weapon && wields ? READINGS.filter(({ theirs }) => theirs).map(({ says }) => says(numbersOf(weapon), KINDS[weapon.kind].blow, 100)) : []),
    wields && wields.weapon.heal > 0 && `Every ${Math.round(1 / wields.weapon.heal)} ${blows} that land give whoever wields it a point of health back.`,
    ...GUARDS.map((what) => what !== 'effort' && guard[what] > 0 && `The armor takes ${percent(guard[what])} ${GUARDING[what].off}.`),
  ].filter((line): line is string => !!line);
}

/** `from` is a number by itself, `to` says of what: "100" and "40 blows" */
export interface Change { name: string; from: string; to: string; better: boolean }

/** What would be different about `after`, of the numbers that change enough to be seen. `state` is how the one before is, and
 *  `then` how the other will be. */
export function changes(before: Making, after: Making, state: State = {}, then = state): Change[] {
  if (!isArms(before) || !isArms(after)) {
    const [was, is] = [before, after].map((it) => guardOf([it as Worn])), [all, now] = [before, after].map((it) => softens(it as Worn));
    return [{ name: 'Every blow', from: all, to: now }, ...GUARDS.map((what) => ({ name: GUARDING[what].name, from: was[what], to: is[what] }))]
      .filter(({ from, to }) => percent(from) !== percent(to)).map(({ name, from, to }) => ({ name, from: percent(from), to: `${percent(to)} less`, better: to > from }));
  }
  const was = numbersOf(before, state), is = numbersOf(after, then);
  return READINGS.flatMap(({ name, of, shown, unit = '', less }) => {
    const a = of(was, state.condition ?? 100), b = of(is, then.condition ?? 100), from = shown(a), to = shown(b);
    return from === to ? [] : [{ name, from, to: to + unit, better: b > a !== !!less }];
  });
}
