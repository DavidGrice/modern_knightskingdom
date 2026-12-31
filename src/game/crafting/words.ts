// A weapon in words: what it is called, what it is made of, and what each of its numbers means to whoever fights with it;
// and what a change to it would do. The windows of the forge and the satchel say no number of their own.
import { ITEMS } from '../data/items';
import { isMeleeSlot, type WeaponSlot } from '../data/weapons';
import { aName, capital, counted, listed, several } from '@/lib/words';
import { percent } from '@/lib/math';
import { PLANS, seatsIn, standard, type Design } from './designs';
import { LEAPS, OF_ELEMENT, VENOM_FOR, WOUNDED } from './elements';
import { BURNS_FOR, CUTS, OF_STONE, SLOWS_FOR, STONES, jewelName, type Stone } from './jewels';
import { OF_GRIP, OF_METAL } from './materials';
import { numbersOf, RUNE, type Numbers } from './numbers';
import type { Weapon } from './pieces';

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

/** what the hand has hold of: a "grip", or a "shaft" */
export const gripOf = (kind: WeaponSlot): string => KINDS[kind].grip;
/** where its element is: "its blade", or "the heads of its bolts" */
export const quenchedIn = (kind: WeaponSlot): string => KINDS[kind].quenched;

/** but for its element */
const isStandard = ({ kind, plan, metal, grip, jewels }: Design): boolean => (
  metal === standard(kind, plan).metal && grip === 'plain' && !jewels.length
);

/** What it is called, until somebody gives it a name of its own: what the forge has always made keeps the name it has. */
export function nameOf(design: Design): string {
  const usual = isStandard(design), { element } = design;
  if (usual && design.plan === 'base' && !element) return ITEMS[design.kind].name;
  const many = (stone: (typeof STONES)[number]) => design.jewels.filter((jewel) => jewel.stone === stone).length;
  // (of as many of each, the first that was set)
  const most = design.jewels.length ? design.jewels.reduce((best, jewel) => (many(jewel.stone) > many(best.stone) ? jewel : best)).stone : null;
  const called = element && OF_ELEMENT[element].called, epithet = most && OF_STONE[most].epithet;
  return [PLANS[design.plan].name, !usual && OF_METAL[design.metal].name, called, KINDS[design.kind].name,
    epithet !== `of ${called}` && epithet, // (no Frost Sword of Frost)
  ].filter(Boolean).join(' ');
}

/** "two clear rubies and a perfect diamond" */
function jewelsIn({ jewels }: Design): string {
  const kinds = new Map<string, number>();
  for (const jewel of jewels) kinds.set(jewelName(jewel), (kinds.get(jewelName(jewel)) ?? 0) + 1);
  return listed([...kinds].map(([kind, many]) => {
    const one = kind.toLowerCase();
    return many === 1 ? aName(one) : `${many === 2 ? 'two' : 'three'} ${several(one)}`;
  }));
}

/** What it is made of, in a sentence. */
export function madeOf(design: Design): string {
  const { metal, grip, plan, kind, element } = design, words = KINDS[kind];
  return [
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
  { name: 'Against the dead', of: (n) => n.undead, shown: (v) => percent(v - 1), unit: ' more', says: (n) => (n.undead > 1 ? `It does ${percent(n.undead - 1)} more harm to the dead.` : null) },
  { name: 'Through a shield', of: (n) => n.pierce, shown: percent, says: (n) => (n.pierce ? `A shield keeps off ${percent(n.pierce)} less of it.` : null) },
  { name: 'Fire', of: (n) => n.burn, shown: percent, says: (n, blow) => (n.burn ? `It sets them alight: ${percent(n.burn)} of each ${blow} over again, in ${BURNS_FOR} seconds.` : null) },
  { name: 'Frost', of: (n) => n.slow, shown: percent, says: (n) => (n.slow ? `It slows them by ${percent(n.slow)} for ${SLOWS_FOR} seconds, their feet and their next blow.` : null) },
  { name: 'Venom', of: (n) => n.venom, shown: percent, says: (n, blow) => (n.venom ? `Its venom does ${percent(n.venom)} of each ${blow} over again, in ${VENOM_FOR} seconds. Another ${blow} only has it begin anew, and the dead do not mind it.` : null) },
  { name: 'To the next foe', of: (n) => n.leap, shown: percent, says: (n, blow) => (n.leap ? `Its lightning leaps on to the next foe within ${LEAPS} meters, with ${percent(n.leap)} of the ${blow}.` : null) },
  { name: 'To the wounded', of: (n) => n.grim, shown: percent, unit: ' more', says: (n) => (n.grim ? `It does ${percent(n.grim)} more harm to whoever has less than ${percent(WOUNDED)} of their health left.` : null) },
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
export const edgeOf = ({ kind, condition }: Weapon): string | null => (
  !isMeleeSlot(kind) ? null : condition <= 0 ? 'blunt' : condition < 100 ? `${Math.round(condition)}% sharp` : 'sharp'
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

export function describe(design: Design, state: State = {}): Description {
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

/** `from` is a number by itself, `to` says of what: "100" and "40 blows" */
export interface Change { name: string; from: string; to: string; better: boolean }

/** What would be different about `after`, of the numbers that change enough to be seen. `state` is how the one before is, and
 *  `then` how the other will be. */
export function changes(before: Design, after: Design, state: State = {}, then = state): Change[] {
  const was = numbersOf(before, state), is = numbersOf(after, then);
  return READINGS.flatMap(({ name, of, shown, unit = '', less }) => {
    const a = of(was, state.condition ?? 100), b = of(is, then.condition ?? 100), from = shown(a), to = shown(b);
    return from === to ? [] : [{ name, from, to: to + unit, better: b > a !== !!less }];
  });
}
