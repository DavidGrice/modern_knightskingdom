// What the shield one wears, the patterns on it and the floor of the hall give, beyond the talents: numbers, in one table,
// and the words that say each of them, made from the number itself. The places that act on them read `gifts` from the store,
// which keeps what `giftsOf` says in step with the mosaic (awake.ts). Names as in data/effects.ts: `…Times` multiplies,
// `…Plus` adds, `…Chance` is a probability.
import { lyingOn, type Levels, type Mosaic } from './mosaic';
import type { FloorId } from './floors';
import { readShield } from './read';
import type { PatternId, ShieldId } from './shields';

export interface Gifts {
  vigourPlus: number;
  staminaPlus: number;
  /** melee damage */
  meleePlus: number;
  /** a blow or a shot at a foe who is not hurt yet */
  firstBlowTimes: number;
  /** how fast vigour comes back by itself */
  healingTimes: number;
  /** the stamina a blow costs that the shield stops */
  blockStaminaTimes: number;
  /** what an arrow or a bolt does to the player */
  arrowTimes: number;
  /** and what anything does */
  hurtTimes: number;
  /** each swing at a building site */
  swingPlus: number;
  /** one more of what one gathers */
  extraYieldChance: number;
  /** experience, in every skill */
  xpTimes: number;
  /** how long the villagers' trips take */
  tripTimes: number;
  /** how fast one rides */
  rideTimes: number;
  /** better prices, buying and selling */
  hagglePlus: number;
}

export const NO_GIFTS: Gifts = {
  vigourPlus: 0, staminaPlus: 0, meleePlus: 0, firstBlowTimes: 1, healingTimes: 1, blockStaminaTimes: 1, arrowTimes: 1, hurtTimes: 1,
  swingPlus: 0, extraYieldChance: 0, xpTimes: 1, tripTimes: 1, rideTimes: 1, hagglePlus: 0,
};

type Gift = Partial<Gifts>;
export const SHIELD_GIFTS: Readonly<Record<ShieldId, Gift>> = {
  knight: { vigourPlus: 1 },
  kite: { blockStaminaTimes: 0.75 },
  round: { arrowTimes: 0.8 },
  builder: { swingPlus: 0.1 },
  great: { vigourPlus: 3 },
};
export const PATTERN_GIFTS: Readonly<Record<PatternId, Gift>> = {
  band: { staminaPlus: 15 },
  pillar: { vigourPlus: 2 },
  cross: { meleePlus: 1 },
  spear: { firstBlowTimes: 1.5 },
  ring: { healingTimes: 2 },
  courses: { extraYieldChance: 0.1 },
  border: { hurtTimes: 0.95 },
  seven: { xpTimes: 1.05 },
};
export const FLOOR_GIFTS: Readonly<Record<FloorId, Gift>> = {
  star: { tripTimes: 0.95 },
  wheel: { rideTimes: 1.1 },
  rose: { hagglePlus: 0.05 },
};

const percent = (share: number) => `${Math.round(Math.abs(share) * 100)}%`;
const WORDS: { readonly [K in keyof Gifts]: (n: number) => string } = {
  vigourPlus: (n) => `${n} more vigour`,
  staminaPlus: (n) => `${n} more stamina`,
  meleePlus: (n) => `${n} more damage with every melee weapon`,
  firstBlowTimes: (n) => `${percent(n - 1)} more damage to a foe who is not hurt yet`,
  healingTimes: (n) => `vigour comes back ${n === 2 ? 'twice' : `${n} times`} as fast`,
  blockStaminaTimes: (n) => `blocking a blow costs ${percent(1 - n)} less stamina`,
  arrowTimes: (n) => `arrows hurt you ${percent(1 - n)} less`,
  hurtTimes: (n) => `everything hurts you ${percent(1 - n)} less`,
  swingPlus: (n) => `every hammer swing counts ${percent(n)} more`,
  extraYieldChance: (n) => `${percent(n)} chance of one more log, stone, herb or fish when you gather`,
  xpTimes: (n) => `${percent(n - 1)} more experience in every skill`,
  tripTimes: (n) => `your villagers need ${percent(1 - n)} less time for each trip`,
  rideTimes: (n) => `you ride ${percent(n - 1)} faster`,
  hagglePlus: (n) => `prices are ${percent(n)} better for you`,
};

/** a gift in words, as a sentence */
export function giftWords(gift: Gift): string {
  const words = (Object.keys(gift) as (keyof Gifts)[]).map((what) => WORDS[what](gift[what]!)).join(', and ');
  return `${words[0].toUpperCase()}${words.slice(1)}.`;
}

/** Several gifts at once: what adds is added up, what multiplies is multiplied. */
export function together(gifts: readonly Gift[]): Gifts {
  const all = { ...NO_GIFTS };
  for (const gift of gifts) {
    for (const what of Object.keys(gift) as (keyof Gifts)[]) all[what] = what.endsWith('Times') ? all[what] * gift[what]! : all[what] + gift[what]!;
  }
  return all;
}

/** `more`, times so much, on top of `had`, in whole numbers. A twentieth of a small award is nothing by itself, so it is the sum
 *  that is rounded, as if all of it had come so: twenty awards of 3 at 1.05 are 63, and not 60. */
export const raised = (had: number, more: number, times: number): number => (
  times === 1 ? more : Math.floor((Math.ceil(had / times - 1e-6) + more) * times + 1e-6) - had
);

/** everything the mosaic gives just now, beside the talents that are awake (`talentsOf`) */
export const giftsOf = (m: Mosaic, levels: Levels): Gifts => together([
  FLOOR_GIFTS[m.floor], SHIELD_GIFTS[m.shield], ...readShield(m.shield, lyingOn(m, levels), levels).patterns.map((pattern) => PATTERN_GIFTS[pattern]),
]);
