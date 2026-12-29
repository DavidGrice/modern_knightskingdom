// Which meeting it is to be. Every one says for itself how likely it is as things stand (`chance`); what is the same for all
// is here: that none comes again before its time, that the player sees first what they have not met yet, and that robbers
// come seldom at first, never twice running, and the surer the longer the road has been quiet.
import type { Meeting, Now } from './types';

/** nobody robs a player before they have met so many people in peace, before the first night is over, nor for less gold */
const FIRST_IN_PEACE = 2, NOTHING_TO_TAKE = 10;
/** how likely robbers are after so many meetings in peace since the last ones */
const CALM = [0, 0.6, 1.2, 2];
/** the crown's patrol, told of robbers, keeps the road for so many days, and leaves them this much of their chance */
const PATROLLED_DAYS = 3, PATROLLED = 0.2;
/** ...and the Magpie, for a friend, for good (deck/magpie.ts) */
const BEFRIENDED = 0.6;
/** nobody likes to lie in a wet bush: what heavy rain leaves of it */
const WET = 0.4, IN_THE_RAIN = 0.6;
/** strong bands make the roads worse, up to this */
const WORST = 1.6;

/** How likely robbers are now, beside anybody else on the road. */
export function tension(now: Now): number {
  const met = Object.values(now.road.met).reduce((sum, { times }) => sum + times, 0);
  if (met < FIRST_IN_PEACE || now.day < 1 || now.gold < NOTHING_TO_TAKE) return 0;
  const told = now.road.notes.patrol;
  return CALM[Math.min(now.road.calm, CALM.length - 1)] * Math.min(WORST, now.pressure) * (now.night > 0.5 ? 1.3 : 1) * (now.rain > WET ? IN_THE_RAIN : 1)
    * (told !== undefined && now.day - told < PATROLLED_DAYS ? PATROLLED : 1)
    * (now.road.notes.magpieFriend !== undefined ? BEFRIENDED : 1);
}

export function weight(meeting: Meeting, now: Now): number {
  const met = now.road.met[meeting.id];
  if (met && now.day - met.day < meeting.rest) return 0;
  return meeting.chance(now) * (meeting.tone === 'tense' ? tension(now) : 1) * (met ? 1 : 2);
}

export function pickMeeting(deck: readonly Meeting[], now: Now, rnd: () => number = Math.random): Meeting | null {
  const weights = deck.map((m) => weight(m, now));
  let at = rnd() * weights.reduce((a, b) => a + b, 0);
  return deck.find((_, i) => weights[i] > 0 && (at -= weights[i]) <= 0) ?? null;
}
