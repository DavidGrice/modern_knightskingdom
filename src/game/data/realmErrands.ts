// The errands that come of how the realm stands: a settlement of the player's that is surrounded, a camp of outlaws that they know of,
// a place that lacks something, somebody who has to get somewhere. Whoever lives at one of the places at stake has one of these at a
// time from the day on which the war begins, and also after it, beside the errands that are their own, and again every other day.
//
// All there is to one stands in its id: what it is, where, and by which day. So an errand that has been taken up is the same
// whatever has happened since, and a save has to keep no more of it than of any other (`realmErrand`).
import { counted, inSentence } from '@/lib/words';
import { hashId, mulberry32 } from '@/lib/rng';
import type { ItemId, SkillId } from '../types';
import type { GameState } from '../store/gameStore';
import { hasBegun, holderOf, isWon, sideOf } from '../war';
import { HIDEOUT_AT } from './hideouts';
import { LEANS, SEATS } from './war';
import { WORLD_DESTINATION_BY_ID } from './worlds';
import { MARKETS } from './markets';
import type { SideQuestDef } from './cast/types';

type Kind = 'relief' | 'camp' | 'goods' | 'letter' | 'escort' | 'foes';
/** what a mark of those errands is in front of their ids: no errand that is written down anywhere has it */
const SIGN = 'realm';
/** whoever has been helped with one has the next after so many days */
export const REST = 2;
/** the days one has for a thing that is waited for: a letter, somebody on the road, a load */
const DAYS = { letter: 2, escort: 2, goods: 4 } as const;

const at = (world: string) => inSentence(WORLD_DESTINATION_BY_ID[world]?.name ?? world);

/** what can be asked for, how many of it, and how one comes by it in words: what counts is what is gathered or made for it */
const LOADS: Partial<Record<ItemId, { need: number; does: string; skill: SkillId }>> = {
  bread: { need: 4, does: 'Bake 4 loaves of bread', skill: 'farming' },
  wheat: { need: 8, does: 'Harvest 8 wheat', skill: 'farming' },
  fish: { need: 4, does: 'Catch 4 fish', skill: 'fishing' },
  plank: { need: 8, does: 'Make 8 planks', skill: 'building' },
  stone: { need: 10, does: 'Mine 10 stone', skill: 'mining' },
  iron_bar: { need: 3, does: 'Smelt 3 iron bars', skill: 'smithing' },
  wood: { need: 10, does: 'Chop 10 logs of wood', skill: 'building' },
};
type Load = keyof typeof LOADS;

const idOf = (kind: Kind, world: string, until = 0, load = '') => [SIGN, kind, world, until, load].join(':');

/** The errand of such an id, or nothing if it is not one of these. */
export function realmErrand(id: string): SideQuestDef | null {
  const [sign, kind, world, day, load] = id.split(':');
  if (sign !== SIGN || !WORLD_DESTINATION_BY_ID[world]) return null;
  const until = Number(day) || undefined, there = at(world);
  switch (kind as Kind) {
    case 'relief': return {
      id, kind: 'defend', target: world, need: 1, takesTo: world, label: `Drive the raiders away from your settlement at ${there}`,
      says: `Have you heard? Raiders lie all around ${there}. Those people cannot wait for long.`, xpSkill: 'combat', xp: 90, rewardItems: { gold: 45 },
    };
    case 'camp': {
      const band = HIDEOUT_AT[world]?.band;
      return band ? {
        id, kind: 'event', target: `campBurned:${band}`, need: 1, takesTo: world, label: `Burn down the camp of ${band} at ${there}`,
        says: `Nobody dares to use the road as long as ${band} have their camp at ${there}. Somebody should put a torch to it, and I thought of you.`, xpSkill: 'combat', xp: 110, rewardItems: { gold: 50 },
      } : null;
    }
    case 'goods': {
      const it = LOADS[load as Load];
      return it ? {
        id, kind: 'deliver', target: load as ItemId, need: it.need, deliverTo: world, until, label: `${it.does} for the people at ${there}`,
        says: `They have run short at ${there}. If you get a load to them in time, they will not forget who sent it.`, xpSkill: it.skill, xp: 60, rewardItems: { gold: 40 },
      } : null;
    }
    case 'letter': return {
      id, kind: 'letter', target: world, need: 1, deliverTo: world, until, label: `Carry a letter to ${there}`,
      says: `This letter has to get to ${there}, and soon. Please do not read it. If you do, please do not laugh.`, xpSkill: 'combat', xp: 40, rewardItems: { gold: 25 },
    };
    case 'escort': return {
      id, kind: 'escort', target: world, need: 1, deliverTo: world, until, label: `Bring a traveler safely to ${there}`,
      says: `There is somebody here who has to get to ${there}, and who has never held a sword. There may be bad people waiting on the way. Will you go along?`, xpSkill: 'combat', xp: 90, rewardItems: { gold: 45 },
    };
    case 'foes': return {
      id, kind: 'kill', target: 'any', need: 6, label: 'Defeat 6 foes to make the roads safer',
      says: 'There are too many swords on the road that belong to nobody I know. Six fewer would be a start.', xpSkill: 'combat', xp: 60, rewardItems: { gold: 30 },
    };
    default: return null;
  }
}
export const isRealmErrand = (id: string): boolean => id.startsWith(`${SIGN}:`);

type Realm = Pick<GameState, 'war' | 'settlements' | 'alliance' | 'completedQuests' | 'allegiance' | 'hideouts' | 'villagers'>;

/** The errand that somebody who lives at `home` has to give on that day, if any. What is most pressing comes first; otherwise it
 *  goes by who they are and by the day. */
export function realmErrandOf(giver: string, home: string | null | undefined, st: Realm, day: number): SideQuestDef | null {
  if (!home || !(home in LEANS) || !hasBegun(st) || day - (st.war.helped[giver] ?? -REST) < REST) return null;
  const roll = mulberry32((hashId(giver) ^ Math.imul(Math.floor(day / REST) + 1, 0x9e3779b1)) >>> 0), side = sideOf(st);
  const pressed = Object.keys(st.settlements).find((world) => st.settlements[world].siege || st.settlements[world].lost);
  if (pressed) return realmErrand(idOf('relief', pressed));
  // (a place that is a lord's own needs nobody's help, and at one's own home one is already)
  const others = Object.keys(LEANS).filter((world) => world !== home && !SEATS[world]);
  const choices: string[] = [];
  for (const h of st.hideouts) if (h.scouted && h.strength > 0) choices.push(idOf('camp', h.destination));
  const wavers = others.filter((world) => !isWon(holderOf(world, st), side)), pool = wavers.length ? wavers : others;
  const place = () => pool[Math.floor(roll() * pool.length)];
  const wants = (world: string) => (MARKETS[world]?.wants ?? []).filter((item) => item in LOADS), to = place(), load = wants(to)[Math.floor(roll() * wants(to).length)];
  if (load) choices.push(idOf('goods', to, day + DAYS.goods - 1, load));
  choices.push(idOf('letter', place(), day + DAYS.letter - 1), idOf('escort', place(), day + DAYS.escort - 1), idOf('foes', home));
  return realmErrand(choices[Math.floor(roll() * choices.length)]);
}

/** how long one has for an errand, in words, or nothing if it can wait */
export function timeLeft({ until }: Pick<SideQuestDef, 'until'>, day: number): string | null {
  if (until === undefined) return null;
  const left = until - day;
  return left < 0 ? 'It is too late for it.' : left === 0 ? 'It has to be there before midnight.' : `You have ${counted(left + 1, 'day')} for it, and this is the first.`;
}
