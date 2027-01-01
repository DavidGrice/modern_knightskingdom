// The people who are always to be found in the places the game has laid itself: they work there, or walk there every day. They
// belong to the folk of the road (folk.ts), who are stepped and drawn as one, but nobody else comes by there: no travelers and no
// robbers (ways.ts, `traveled`). Who they are and what they say is in a file for each place.
//
// The director (director.ts) steps them. Nobody comes or goes before the player's eyes, but for those under the hill: they are
// there as soon as he is under it, and not for whoever is out in the open (ground.ts, isBeneath), and one cannot see from there to here.
import { audio } from '@/lib/audio';
import { WORLD_DESTINATION_BY_ID } from '../../data/worlds';
import { worldEnv } from '../../env';
import { keepWatch } from '../../facing';
import { isBeneath } from '../../ground';
import { METRES } from '../../gardens/plan';
import { addFolk, gesture, go, inTalk, removeFolk, stand } from '../folk';
import { hail } from '../now';
import { greet, isMet } from '../passers';
import { away, canGo, unseen } from '../spots';
import { openTalk, sayings } from '../talk';
import type { Folk, Spot } from '../types';
import { ON_THE_COAST } from './coast';
import { IN_THE_DEEPS } from './deeps';
import { IN_THE_FIELD } from './field';
import { IN_THE_HARBOR } from './harbor';
import { ON_THE_ISLE } from './isle';
import { ON_THE_MOOR } from './moor';
import { IN_THE_WOOD } from './wood';
import { IN_THE_GARDENS } from './gardens';
import type { Keeper, Stop } from './types';

export const KEEPERS: Readonly<Record<string, readonly Keeper[]>> = { 'queens-gardens': IN_THE_GARDENS, 'jewel-deeps': IN_THE_DEEPS, 'builders-field': IN_THE_FIELD, 'barrow-moor': ON_THE_MOOR, 'hollow-wood': IN_THE_WOOD, 'amber-coast': ON_THE_COAST, 'lantern-harbor': IN_THE_HARBOR, 'ember-isle': ON_THE_ISLE };
export const isKept = (world: string | null): world is string => world !== null && world in KEEPERS;

/** one of them who is there: `stop`, the last of their round that they came to, and how long until they do something again */
interface There { who: Keeper; folk: Folk; stop: number; stays: number; rests: number; strikes: number; hasCalled: boolean }

let there: There[] = [], arrived = true, since = 0;

export function forgetKeepers(): void {
  removeFolk(there.map(({ folk }) => folk));
  there = [];
  arrived = true;
}

/** how fast they go, who have the whole day (metres a second) */
const PACE = 1.05;
/** how often it is looked at who is there (seconds) */
const LOOKS = 0.25;
/** under the hill nobody sets out who is farther from the player than this (metres): the walkers' map does not reach there, and
 *  without it they would go straight on, through the rock */
const KNOWN = 36;
/** a pickaxe is heard so loud, beside the player's own */
const LOUD = 0.3;
/** no pickaxe is swung before its miner faces the rock again (radians) */
const FACES = 0.15;

const between = ([min, max]: readonly [number, number]): number => min + Math.random() * (max - min);
const isAbout = ({ below, when }: Keeper): boolean => (below ? isBeneath() : when?.() ?? true);
export function spotOf(world: string, { x, z, high }: Stop): Spot & { lift?: number } {
  const { origin } = WORLD_DESTINATION_BY_ID[world];
  return { x: origin.x + x * METRES.stud, z: origin.z + z * METRES.stud, lift: high };
}

function add(world: string, who: Keeper): void {
  const { name, what, look, arms, tool, seat, at: [first] } = who;
  const folk = addFolk({ name, what, look, arms, tool, seat, held: seat === undefined ? undefined : 'seated' }, spotOf(world, first), world, first.yaw ?? 0, { do: 'stand', heedless: seat !== undefined || !!tool });
  folk.lift = first.high;
  const where = WORLD_DESTINATION_BY_ID[world].name;
  folk.offers = {
    label: `Talk to ${name}`,
    take: () => {
      const { says = [], pages } = who, today = worldEnv.dayCount % (says.length || 1), words = [...says.slice(today), ...says.slice(0, today)];
      if (pages) openTalk(folk, pages(), 'hail', where);
      else openTalk(folk, sayings(words, `${hail()}.`, { words: 'Good day to you.', mark: 'hand' }, () => gesture(folk, 'anim_c_pleased', 2.4)), '0', where);
    },
  };
  there.push({ who, folk, stop: 0, stays: first.stays ?? 0, rests: who.habit ? between(who.habit.rests) : 0, strikes: 0, hasCalled: !who.calls });
}

/** on to the next stop of their round; there they look the way it says */
function goOn(world: string, one: There): void {
  const { at } = one.who, next = (one.stop + 1) % at.length, { yaw, stays = 0 } = at[next];
  go(one.folk, [spotOf(world, at[next])], PACE, () => {
    one.stop = next;
    one.stays = stays;
    stand(one.folk, { post: yaw });
  });
}

/** one frame of what somebody does who stands where they are to be */
function act(world: string, one: There, dt: number): void {
  const { who: { at, habit, calls, below }, folk } = one;
  if (one.strikes > 0 && (one.strikes -= dt) <= 0) audio.playAt('brick_collide', folk.x, folk.z, LOUD);
  if (inTalk.with === folk.id || folk.doing.do !== 'stand') return;
  const call = one.hasCalled ? null : typeof calls === 'function' ? calls() : calls;
  if (call && isMet(world, folk)) {
    one.hasCalled = true;
    greet(folk, call);
    return;
  }
  // (who has their back to everybody turns to nobody but whom they talk to, and then back to their work)
  if (folk.doing.heedless) keepWatch(folk, { x: folk.x, z: folk.z, yaw: folk.post }, null, dt);
  if (folk.gesture) return;
  if (at.length > 1 && (one.stays -= dt) <= 0 && !(below && away(folk) > KNOWN)) { goOn(world, one); return; }
  if (!habit || (one.rests -= dt) > 0 || (habit.strikes && Math.abs(folk.yaw - folk.post) > FACES)) return;
  gesture(folk, habit.clip, habit.lasts, { timeScale: habit.timeScale });
  one.strikes = habit.strikes ?? 0;
  one.rests = between(habit.rests);
}

/** One frame of all who belong to a place the player is in. */
export function stepKeepers(world: string, dt: number): void {
  for (const one of there) act(world, one, dt);
  if ((since += dt) < LOOKS) return;
  since = 0;
  const gone = there.filter(({ who, folk }) => !isAbout(who) && (who.below || canGo(world, folk)));
  if (gone.length) {
    removeFolk(gone.map(({ folk }) => folk));
    there = there.filter((one) => !gone.includes(one));
  }
  for (const who of KEEPERS[world]) {
    if (isAbout(who) && !there.some((one) => one.who === who) && (arrived || unseen(world, spotOf(world, who.at[0])))) add(world, who);
  }
  arrived = false;
}
