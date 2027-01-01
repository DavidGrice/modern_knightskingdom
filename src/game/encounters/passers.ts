// The ordinary travelers: somebody is always on the road by day, going somewhere of their own, and says good day. They want
// nothing. What they tell is so (news.ts), and one can ask them where they are bound.
import { capital } from '@/lib/words';
import { pickWith } from '@/lib/rng';
import { worldEnv } from '../env';
import { majorEventOn } from '../majorEvents';
import { playerState } from '../playerState';
import { callAs, folkSpeaks } from '../voices';
import { addFolk, gesture, go, removeFolk } from './folk';
import { deedsSoFar, freshNews, newsOf } from './news';
import { hail, roadNow } from './now';
import { somebody, type Garb } from './people';
import { away, berthNear, unseen } from './spots';
import { openTalk } from './talk';
import type { Folk, Page, Spot } from './types';
import { bearing, landmarksIn } from './ways';

/** `there`: they have been to the end of their way */
interface Passer { folk: Folk; greeted: boolean; told: Set<string>; there: boolean }

/** how many are about at once: by day, and in the dark or in heavy rain */
const BY_DAY = 3, BY_NIGHT = 1;
/** seconds from one setting out to the next */
const NEXT_IN: [number, number] = [12, 45];
/** how near the player they set out, and how far off they are forgotten: at home, and in the other worlds, whose walkers'
 *  map reaches no further */
const SET_OUT = { home: [36, 95], away: [26, 46] } as const;
const FORGOTTEN = { home: 120, away: 62 };
/** who has got to where they were going is seen no more, so far off at the least */
const GONE_FROM = 24;
/** they greet whoever comes so near */
const GREETS = 5.5;

const TRADES: readonly { what: string; garb: Garb; bound: readonly string[] }[] = [
  { what: 'on the way to market', garb: 'plain', bound: ['I have eggs to sell before they are chickens.', 'I am going to sell a cow. The cow does not know yet.'] },
  { what: 'a mason out of work', garb: 'plain', bound: ['Wherever a wall has fallen down. There is always one.', 'I heard that somebody here builds castles. I lay a very straight brick.'] },
  { what: 'on the way home', garb: 'plain', bound: ['Home. Two days yet, if my boots last.', 'Home, to a warm hearth and a long list of what I forgot to buy.'] },
  { what: 'a weaver', garb: 'bright', bound: ['To the dyers. They have a new red, and I want to be the first in it.'] },
  { what: 'on a pilgrimage', garb: 'pilgrim', bound: ['To the old ruins. I promised it when I was ill. I am sorry to say that I got well.'] },
  { what: 'a hedge scholar', garb: 'pilgrim', bound: ['I am counting the towers of the realm. Please do not build any more until I am done.'] },
  { what: 'a hired hand', garb: 'plain', bound: ['To the harvest. If there is no harvest, to the next inn.'] },
];

let about: Passer[] = [], next = 3;

/** whether the player is so near to somebody, on his feet and before their eyes, that they greet him */
export const isMet = (world: string | null, f: Folk): boolean => away(f) <= GREETS && !playerState.riding && !unseen(world, f);
export function greet(f: Folk, words: string, rnd: () => number = Math.random): void {
  gesture(f, rnd() < 0.5 ? 'anim_r_greet1' : 'anim_r_greet2', 1.8);
  callAs(folkSpeaks(f.name, f.look), words, { at: f });
}

export function forgetPassers(): void {
  removeFolk(about.map((p) => p.folk));
  about = [];
  next = 3;
}

function setOut(world: string | null, rnd: () => number): void {
  const at = berthNear(world, world === null ? SET_OUT.home : SET_OUT.away, rnd);
  if (!at) return;
  const trade = pickWith(rnd, TRADES), who = somebody(rnd, trade.garb, undefined, about.map((p) => p.folk.name));
  const folk = addFolk({ name: who.name, what: trade.what, look: who.look }, at, world);
  const passer: Passer = { folk, greeted: false, told: new Set(), there: false };
  const onward = (to: Spot[], back: Spot[]) => go(folk, to, 1.05 + rnd() * 0.35, () => { passer.there = true; onward(back, to); });
  // at the end of their way, if anybody still sees them, they have forgotten something and go back
  onward(at.onward, [{ x: at.x, z: at.z }, ...at.back]);
  const bound = pickWith(rnd, trade.bound);
  folk.offers = { label: `Talk to ${who.name}`, take: () => openTalk(folk, pagesOf(passer, bound, rnd), 'hail') };
  about.push(passer);
}

function pagesOf(passer: Passer, bound: string, rnd: () => number): Record<string, () => Page> {
  const leave = { words: 'Safe travels.', mark: 'hand' } as const;
  const asks = (told: string): Page => ({
    words: told,
    choices: [
      ...(newsOf(roadNow(), deedsSoFar()).some((l) => !passer.told.has(l)) ? [{ words: 'What news from the road?', mark: 'horn', does: () => 'news' } as const] : []),
      { words: 'Where are you bound?', mark: 'boot', does: () => 'bound' },
      leave,
    ],
  });
  return {
    hail: () => { passer.greeted = true; return asks(`${hail()}, friend. ${freshNews(roadNow(), passer.told, rnd) ?? 'All quiet on the road, thank heaven.'}`); },
    news: () => asks(freshNews(roadNow(), passer.told, rnd) ?? 'That is all I know, and some of it twice.'),
    bound: () => {
      const { x, z, region } = passer.folk, [place] = landmarksIn(region, roadNow().quests).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      const near = place && Math.hypot(place.x - x, place.z - z) > 15 ? ` ${capital(place.name)} is ${bearing(passer.folk, place)} of here, if that is where you are going.` : '';
      return { words: bound + near, choices: [{ words: 'What news from the road?', mark: 'horn', does: () => 'news' }, leave] };
    },
  };
}

/** Four times a second, `passed` seconds since the last: who has gone, who sets out, who says good day. */
export function stepPassers(world: string | null, passed: number, rnd: () => number = Math.random): void {
  // (those who are one too many, since it has got dark or begun to rain, have found a roof)
  const most = worldEnv.night > 0.5 || worldEnv.rain > 0.5 ? BY_NIGHT : BY_DAY;
  const gone = about.filter(({ folk, there }, i) => (
    away(folk) > (world === null ? FORGOTTEN.home : FORGOTTEN.away) || ((there || i >= most) && away(folk) > GONE_FROM && unseen(world, folk))
  ));
  if (gone.length) {
    removeFolk(gone.map((p) => p.folk));
    about = about.filter((p) => !gone.includes(p));
  }
  for (const p of about) {
    if (p.greeted || !isMet(world, p.folk)) continue;
    p.greeted = true;
    greet(p.folk, `${hail()}, ${rnd() < 0.5 ? 'traveler' : 'friend'}.`, rnd);
  }
  if ((next -= passed) > 0 || majorEventOn() || about.length >= most) return;
  next = NEXT_IN[0] + rnd() * (NEXT_IN[1] - NEXT_IN[0]);
  setOut(world, rnd);
}
