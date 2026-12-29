// A weapon in words: what it is called, what it is made of, and what each of its numbers means to whoever fights with it;
// and what a change to it would do. The windows of the forge and the satchel say no number of their own.
import { ITEMS } from '../data/items';
import { meleeTierItem } from '../data/melee';
import { isMeleeSlot, type WeaponSlot } from '../data/weapons';
import type { ItemId } from '../types';
import { aName, capital, counted } from '@/lib/words';
import { percent } from '@/lib/math';
import { PLANS, seatsIn, standard, type Design } from './designs';
import { BURNS_FOR, OF_CUT, OF_STONE, SLOWS_FOR, STONES } from './jewels';
import { OF_GRIP, OF_METAL } from './materials';
import { numbersOf, type Numbers } from './numbers';

const KINDS: Readonly<Record<WeaponSlot, {
  name: string;
  /** what the hand has hold of; how one says what does the harm, and what of it is made of metal */
  grip: string;
  blow: string;
  metal: string;
}>> = {
  sword: { name: 'Sword', grip: 'grip', blow: 'blow', metal: '' },
  halberd: { name: 'Halberd', grip: 'shaft', blow: 'blow', metal: '' },
  spear: { name: 'Spear', grip: 'shaft', blow: 'thrust', metal: '' },
  crossbow: { name: 'Crossbow', grip: 'stock', blow: 'bolt', metal: ' for its bow and the heads of its bolts' },
  longbow: { name: 'Longbow', grip: 'stave', blow: 'arrow', metal: ' for its tips and the heads of its arrows' },
};

/** The thing it is counted as, in a satchel or the Armory. */
export const itemOf = ({ kind, plan }: Pick<Design, 'kind' | 'plan'>): ItemId => (
  (isMeleeSlot(kind) ? meleeTierItem(kind, plan) : null) ?? kind
);

const isStandard = ({ kind, plan, metal, grip, jewels }: Design): boolean => (
  metal === standard(kind, plan).metal && grip === 'plain' && !jewels.length
);

/** What it is called, until somebody gives it a name of its own: what the forge has always made keeps the name it has. */
export function nameOf(design: Design): string {
  if (isStandard(design)) return ITEMS[itemOf(design)].name;
  const many = (stone: (typeof STONES)[number]) => design.jewels.filter((jewel) => jewel.stone === stone).length;
  // (of as many of each, the first that was set)
  const most = design.jewels.length ? design.jewels.reduce((best, jewel) => (many(jewel.stone) > many(best.stone) ? jewel : best)).stone : null;
  return [PLANS[design.plan].name, OF_METAL[design.metal].name, KINDS[design.kind].name, most && OF_STONE[most].epithet].filter(Boolean).join(' ');
}

/** "two clear rubies and a perfect diamond" */
function jewelsIn({ jewels }: Design): string {
  const kinds = new Map<string, number>();
  for (const { stone, cut } of jewels) kinds.set(`${OF_CUT[cut]} ${OF_STONE[stone].name}`, (kinds.get(`${OF_CUT[cut]} ${OF_STONE[stone].name}`) ?? 0) + 1);
  const each = [...kinds].map(([kind, many]) => {
    const one = kind.toLowerCase();
    return many === 1 ? aName(one) : `${many === 2 ? 'two' : 'three'} ${one.replace(/y$/, 'ie')}s`;
  });
  return each.length < 2 ? each.join('') : `${each.slice(0, -1).join(', ')} and ${each.at(-1)}`;
}

/** What it is made of, in a sentence. */
export function madeOf(design: Design): string {
  const { metal, grip, plan, kind } = design, words = KINDS[kind];
  return [
    `${capital(OF_METAL[metal].name.toLowerCase())}${words.metal}`,
    grip !== 'plain' && `with ${aName(`${OF_GRIP[grip].name.toLowerCase()} ${words.grip}`)}`,
    design.jewels.length > 0 && `set with ${jewelsIn(design)}`,
    plan !== 'base' && `made by a ${PLANS[plan].drawing.toLowerCase()}`,
  ].filter(Boolean).join(', ') + '.';
}

/** to a tenth, or to a hundredth: 3.5, 0.48 */
const tenth = (n: number) => Math.round(n * 10) / 10, hundredth = (n: number) => Math.round(n * 100) / 100;
/** how many blows a sharp weapon stays sharp for (a use takes 2 of 100: data/derivedStats.ts), to the nearest five */
const sharpFor = (n: Numbers) => Math.round(50 / n.wear / 5) * 5;

interface Reading {
  name: string;
  of: (n: Numbers) => number;
  shown: (value: number) => string;
  /** whether less of it is better */
  less?: boolean;
  /** the same in a sentence; null where there is nothing to say */
  says: (n: Numbers, blow: string) => string | null;
}

/** every number of a weapon that a metal, a grip or a jewel can change */
const READINGS: readonly Reading[] = [
  {
    name: 'Harm', of: (n) => n.dmg, shown: (v) => String(tenth(v)),
    says: (n, blow) => (n.snap === n.dmg ? `${capital(aName(blow))} does ${tenth(n.dmg)} harm.`
      : `${capital(aName(blow))} does ${tenth(n.snap)} harm when you let go at once, and ${tenth(n.dmg)} at full draw.`),
  },
  { name: 'Time between', of: (n) => n.cd, shown: (v) => `${hundredth(v)} s`, less: true, says: (n) => `You are ready for the next after ${counted(hundredth(n.cd), 'second')}.` },
  { name: 'Stamina', of: (n) => n.stamina, shown: (v) => String(tenth(v)), less: true, says: (n, blow) => (n.stamina ? `Each ${blow} takes ${tenth(n.stamina)} stamina.` : null) },
  { name: 'Stays sharp for', of: sharpFor, shown: (v) => counted(v, 'blow'), says: (n, blow) => (n.stamina ? `It stays sharp for about ${counted(sharpFor(n), blow)}.` : null) },
  { name: 'Against the dead', of: (n) => n.undead, shown: (v) => `${percent(v - 1)} more`, says: (n) => (n.undead > 1 ? `It does ${percent(n.undead - 1)} more harm to the dead.` : null) },
  { name: 'Through a shield', of: (n) => n.pierce, shown: percent, says: (n) => (n.pierce ? `A shield keeps off ${percent(n.pierce)} less of it.` : null) },
  { name: 'Fire', of: (n) => n.burn, shown: percent, says: (n, blow) => (n.burn ? `It sets them alight: ${percent(n.burn)} of each ${blow} over again, in ${BURNS_FOR} seconds.` : null) },
  { name: 'Frost', of: (n) => n.slow, shown: percent, says: (n) => (n.slow ? `It slows them by ${percent(n.slow)} for ${SLOWS_FOR} seconds, their feet and their next blow.` : null) },
  { name: 'Health back', of: (n) => n.heal, shown: (v) => String(hundredth(v)), says: (n, blow) => (n.heal ? `You get a point of health back for every ${Math.round(1 / n.heal)} ${blow}s that land.` : null) },
];

/** How it is at the moment, and what else there is to know of it. */
interface State { condition?: number; rune?: boolean }

export interface Description {
  name: string;
  /** what it is made of */
  made: string;
  /** what it does, a sentence each */
  does: string[];
}

export function describe(design: Design, state: State = {}): Description {
  const numbers = numbersOf(design, state), { blow } = KINDS[design.kind];
  const free = seatsIn(design) - design.jewels.length;
  return {
    name: nameOf(design),
    made: madeOf(design),
    does: [
      ...READINGS.map(({ says }) => says(numbers, blow)),
      state.condition !== undefined && state.condition <= 0 ? 'It is blunt, and does half of what it could.' : null,
      free > 0 ? `There is room in it for ${counted(free, 'jewel')}.` : null,
    ].filter((line) => line !== null),
  };
}

export interface Change { name: string; from: string; to: string; better: boolean }

/** What would be different about `after`, of the numbers that change enough to be seen. */
export function changes(before: Design, after: Design, state: State = {}): Change[] {
  const was = numbersOf(before, state), is = numbersOf(after, state);
  return READINGS.flatMap(({ name, of, shown, less }) => {
    const from = shown(of(was)), to = shown(of(is));
    return from === to ? [] : [{ name, from, to, better: of(is) > of(was) !== !!less }];
  });
}
