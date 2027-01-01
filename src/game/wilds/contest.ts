// The contests of the wild places: marks to be hit one after the other, or poles to be ridden by, before the time is up. One is on at a
// time. Whoever holds it gives a prize for the first time that one wins, and a smaller one once a day after that.
//
// Stepped by what draws its marks (components/places/ContestMarks.tsx), told at the top of the view (components/hud/eventWords.ts).
import { audio } from '@/lib/audio';
import { worldEnv } from '../env';
import { gameClock } from '../clock';
import { marks, type Mark } from '../combat/marks';
import { playerState } from '../playerState';
import { LOTS, type RealmPlace } from '../realm/plan';
import { ridingState } from '../riding';
import { useGameStore } from '../store/gameStore';
import { onSessionReset } from '../store/sessionHooks';
import type { ContestId } from '../types';
import { prizeKey, type Goods } from './finds';

export interface Contest {
  id: ContestId;
  place: RealmPlace;
  how: 'shoot' | 'ride';
  title: string;
  /** what each of them is called: "3 of 10 marks" */
  marks: string;
  seconds: number;
  /** where they are, in the order they are to be come by (metres, from the middle of the place) */
  spots: readonly { x: number; y: number; z: number }[];
  first: Goods;
  again: Goods;
}
export const contest: { on: Contest | null; done: number; deadline: number } = { on: null, done: 0, deadline: 0 };

/** how far from its middle a mark can be hit, and how near to a pole one has to ride by it (metres) */
export const MARK_R = 0.75;
const BY = 5.5;
/** whoever walks away from it that far has given it up (metres from the middle of the place) */
const AWAY = 30;

/** the mark that is up now, for the arrows (combat/projectiles.ts) */
let mark: Mark | null = null;
function setUp(): void {
  if (mark) marks.delete(mark);
  mark = null;
  const { on, done } = contest;
  if (on?.how !== 'shoot') return;
  const { x, y, z } = on.spots[done], lot = LOTS[on.place];
  marks.add(mark = { world: on.place, x: lot.x + x, y, z: lot.z + z, r: MARK_R, hit: next });
}

export function beginContest(one: Contest): void {
  Object.assign(contest, { on: one, done: 0, deadline: gameClock.now() + one.seconds * 1000 });
  setUp();
  audio.play('horn', 0.8);
}
export function endContest(): void {
  contest.on = null;
  setUp();
}
onSessionReset(endContest);

/** one more of them, and with the last the contest is won */
function next(): void {
  const { on } = contest;
  if (!on) return;
  audio.play('brick_link', 0.9);
  if (++contest.done < on.spots.length) { setUp(); return; }
  endContest();
  useGameStore.getState().winContest(on.id, on.first, on.again);
}

/** One frame of the contest that is on. */
export function stepContest(): void {
  const { on, done, deadline } = contest;
  if (!on) return;
  const { destination, notify } = useGameStore.getState(), lot = LOTS[on.place], [x, z] = [playerState.x - lot.x, playerState.z - lot.z];
  if (destination !== on.place || Math.max(Math.abs(x) - lot.halfX, Math.abs(z) - lot.halfZ) > -AWAY + 20) { endContest(); notify('You leave the contest.'); return; }
  if (gameClock.now() > deadline) {
    endContest();
    audio.play('horn', 0.5);
    notify(`The time is up, with ${done} of ${on.spots.length} ${on.marks}. Try it again.`);
    return;
  }
  if (on.how === 'ride' && ridingState.active && Math.hypot(on.spots[done].x - x, on.spots[done].z - z) < BY) next();
}

/** whether they have had what there is to win in it today */
export const hasPrizeToday = (id: ContestId): boolean => useGameStore.getState().places.taken[prizeKey(id)] === worldEnv.dayCount;
