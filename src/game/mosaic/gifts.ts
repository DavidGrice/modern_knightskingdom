// What the shield one wears, the patterns on it, the floor of the hall and the pictures on its walls give, beyond the
// talents: numbers, in one table, and the words that say each of them, made from the number itself. What one wears and walks
// on helps oneself, a picture mostly the realm: each of its parts gives something, and the whole of it something more. The
// places that act on them read `gifts` from the store, which keeps what `giftsOf` says in step with the mosaic (awake.ts).
// Names as in data/effects.ts: `…Times` multiplies, `…Plus` adds, `…Chance` is a probability.
import { capital, counted } from '@/lib/words';
import type { SkillId } from '../types';
import type { FloorId } from './floors';
import { isWhole, lyingOn, type Levels, type Mosaic } from './mosaic';
import { PICTURES, PICTURE_IDS, type PictureId } from './pictures';
import { readShield } from './read';
import type { PatternId, ShieldId } from './shields';
import { isLaid } from './stones';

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
  /** what a use takes off a tool or a weapon */
  wearTimes: number;
  /** milliseconds more to pull up a fish that bites */
  bitePlusMs: number;
  /** seconds that a foe whom the player has marked shines longer */
  markPlus: number;

  // the guards
  guardHealthPlus: number;
  /** each of their blows and shots: first what is added to it, then how many times the whole counts */
  guardMeleePlus: number;
  guardTimes: number;
  /** what a blow does to them */
  guardHurtTimes: number;
  /** how fast they run */
  guardPaceTimes: number;
  /** meters farther that they see a raider */
  guardEyesPlus: number;
  /** how fast they shoot at a dragon */
  dragonShotTimes: number;

  // raids on the homestead
  /** the chance that one sets out */
  raidTimes: number;
  /** how many come behind the leader */
  raidersPlus: number;
  /** seconds between the horn and the raiders */
  warningPlus: number;
  /** so many goods more (or fewer) a thief runs off with */
  thiefLoadPlus: number;
  /** the health at which a bandit loses heart */
  heartPlus: number;
  /** what raiders and their engines do to whatever stands at home... */
  harmTimes: number;
  /** ...and what a dragon's fire does to it */
  dragonFireTimes: number;
  /** what the player's own engines do to foes */
  engineTimes: number;
  /** seconds that a raider whom the player has beaten lies there longer */
  liePlus: number;
  ransomTimes: number;
  /** more iron ore that a raid leaves behind which was beaten back */
  oreLeftPlus: number;

  // work and trade
  /** how fast the builders build */
  buildersTimes: number;
  /** more that a miner and a fisherman bring home from a trip */
  minersPlus: number;
  fishersPlus: number;
  /** more wheat in every harvest, and how long it takes to ripen */
  sheavesPlus: number;
  growTimes: number;
  /** more herbs in a patch that has grown back */
  herbsPlus: number;
  /** the chance that somebody's supper costs the stores nothing */
  freeSupperChance: number;
  taxTimes: number;
  /** the gold of the settlements */
  settlementTimes: number;
  /** how long a caravan is on the road */
  caravanTimes: number;
}

export const NO_GIFTS: Gifts = {
  vigourPlus: 0, staminaPlus: 0, meleePlus: 0, firstBlowTimes: 1, healingTimes: 1, blockStaminaTimes: 1, arrowTimes: 1, hurtTimes: 1,
  swingPlus: 0, extraYieldChance: 0, xpTimes: 1, tripTimes: 1, rideTimes: 1, hagglePlus: 0, wearTimes: 1, bitePlusMs: 0, markPlus: 0,
  guardHealthPlus: 0, guardMeleePlus: 0, guardTimes: 1, guardHurtTimes: 1, guardPaceTimes: 1, guardEyesPlus: 0, dragonShotTimes: 1,
  raidTimes: 1, raidersPlus: 0, warningPlus: 0, thiefLoadPlus: 0, heartPlus: 0, harmTimes: 1, dragonFireTimes: 1, engineTimes: 1,
  liePlus: 0, ransomTimes: 1, oreLeftPlus: 0,
  buildersTimes: 1, minersPlus: 0, fishersPlus: 0, sheavesPlus: 0, growTimes: 1, herbsPlus: 0, freeSupperChance: 0, taxTimes: 1,
  settlementTimes: 1, caravanTimes: 1,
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
/** what each part of a picture gives, and what the whole of it gives beside them */
export const PICTURE_GIFTS: Readonly<Record<PictureId, { whole: Gift; parts: Readonly<Partial<Record<SkillId, Gift>>> }>> = {
  lion: {
    whole: { guardTimes: 1.1 },
    parts: { farming: { guardEyesPlus: 4 }, smithing: { guardHurtTimes: 0.9 }, building: { taxTimes: 1.1 }, combat: { guardMeleePlus: 1 }, fishing: { guardHealthPlus: 5 } },
  },
  keep: {
    whole: { harmTimes: 0.9 },
    parts: {
      building: { buildersTimes: 1.1 }, smithing: { thiefLoadPlus: -5 }, combat: { warningPlus: 10 }, woodcutting: { sheavesPlus: 1 },
      farming: { caravanTimes: 0.75 }, mining: { minersPlus: 1 }, fishing: { tripTimes: 0.97 },
    },
  },
  dragon: {
    whole: { dragonFireTimes: 0.75 },
    parts: {
      woodcutting: { dragonShotTimes: 1.25 }, combat: { engineTimes: 1.25 }, farming: { markPlus: 5 }, building: { wearTimes: 0.9 },
      smithing: { hurtTimes: 0.97 }, mining: { raidTimes: 0.9 },
    },
  },
  bull: {
    whole: { raidersPlus: -1 },
    parts: { smithing: { heartPlus: 1 }, combat: { guardPaceTimes: 1.1 }, building: { liePlus: 3 }, farming: { ransomTimes: 1.2 }, mining: { oreLeftPlus: 2 } },
  },
  salmon: {
    whole: { settlementTimes: 1.25 },
    parts: {
      fishing: { fishersPlus: 1 }, smithing: { bitePlusMs: 200 }, building: { hagglePlus: 0.03 }, combat: { freeSupperChance: 0.2 },
      farming: { growTimes: 0.95 }, woodcutting: { herbsPlus: 2 },
    },
  },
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
  wearTimes: (n) => `your tools and weapons wear ${percent(1 - n)} slower`,
  bitePlusMs: (n) => `a fish that bites stays on your hook ${n / 1000} seconds longer`,
  markPlus: (n) => `a foe whom you mark shines ${n} seconds longer`,
  guardHealthPlus: (n) => `your guards have ${n} more health`,
  guardMeleePlus: (n) => `each blow and shot of your guards does ${n} more damage`,
  guardTimes: (n) => `your guards do ${percent(n - 1)} more damage`,
  guardHurtTimes: (n) => `foes hurt your guards ${percent(1 - n)} less`,
  guardPaceTimes: (n) => `your guards run ${percent(n - 1)} faster`,
  guardEyesPlus: (n) => `your guards see a raider from ${n} meters farther away`,
  dragonShotTimes: (n) => `your guards shoot at a dragon ${percent(n - 1)} faster`,
  raidTimes: (n) => `the chance of a raid on your homestead is ${percent(1 - n)} smaller`,
  raidersPlus: (n) => `every raid on your homestead brings ${counted(-n, 'raider')} fewer`,
  warningPlus: (n) => `the horn warns you of a raid ${n} seconds earlier`,
  thiefLoadPlus: (n) => `a thief in a raid carries off ${-n} goods fewer`,
  heartPlus: (n) => `a bandit loses heart and runs with ${n} more health left`,
  harmTimes: (n) => `raiders do ${percent(1 - n)} less harm to whatever you have built at home`,
  dragonFireTimes: (n) => `the fire of a dragon does ${percent(1 - n)} less harm to your homestead`,
  engineTimes: (n) => `your siege engines do ${percent(n - 1)} more damage to foes`,
  liePlus: (n) => `a raider whom you have beaten lies there ${n} seconds longer`,
  ransomTimes: (n) => `your prisoners pay ${percent(n - 1)} more for their freedom`,
  oreLeftPlus: (n) => `a raid that you beat back leaves ${n} more iron ore behind`,
  buildersTimes: (n) => `your builders work ${percent(n - 1)} faster`,
  minersPlus: (n) => `your miners bring ${n} more home from every trip`,
  fishersPlus: (n) => `your fishermen bring ${n} more home from every trip`,
  sheavesPlus: (n) => `every harvest gives ${n} more wheat`,
  growTimes: (n) => `wheat ripens ${percent(1 - n)} sooner`,
  herbsPlus: (n) => `a patch of herbs that grows back has ${n} more in it`,
  freeSupperChance: (n) => `${percent(n)} chance that a villager's supper costs your stores nothing`,
  taxTimes: (n) => `taxes bring you ${percent(n - 1)} more gold`,
  settlementTimes: (n) => `your settlements pay you ${percent(n - 1)} more gold`,
  caravanTimes: (n) => `your caravans are back ${percent(1 - n)} sooner`,
};

/** a gift in words, as a sentence, which may begin with something else: `when` it is given */
export function giftWords(gift: Gift, when = ''): string {
  const words = (Object.keys(gift) as (keyof Gifts)[]).map((what) => WORDS[what](gift[what]!)).join(', and ');
  return when ? `${when} ${words}.` : `${capital(words)}.`;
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

/** what a picture gives with as much of it as is laid */
function pictureGifts(m: Mosaic, id: PictureId): Gift[] {
  if (!m.poured[id]) return [];
  const { whole, parts } = PICTURE_GIFTS[id];
  return [...(Object.keys(PICTURES[id].parts) as SkillId[]).filter((skill) => isLaid(m, id, skill)).map((skill) => parts[skill]!), ...(isWhole(m, id) ? [whole] : [])];
}

/** everything the mosaic gives just now, beside the talents that are awake (`talentsOf`) */
export const giftsOf = (m: Mosaic, levels: Levels): Gifts => together([
  FLOOR_GIFTS[m.floor], SHIELD_GIFTS[m.shield], ...readShield(m.shield, lyingOn(m, levels), levels).patterns.map((pattern) => PATTERN_GIFTS[pattern]),
  ...PICTURE_IDS.flatMap((id) => pictureGifts(m, id)),
]);
