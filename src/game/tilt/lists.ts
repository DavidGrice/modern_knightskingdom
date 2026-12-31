// A joust at the Tourney Grounds. Richard asks for it where one talks to him, or from the saddle (tiltOffer), and on a feast day
// others do as well (feastDay.ts); then the two of them sit on their horses at either end of the rail, a horn is blown, and they
// ride at each other, three times. The horse knows the way. The player aims, by looking where the lance is to land, and may keep
// a shield up; the rules are in rules.ts and the way they ride in course.ts.
//
// Nobody comes to harm: a fall costs the joust and nothing else. Nothing of it is saved but what one wins, and a line in the
// Chronicle. It stands still while a window is open, since the player's own frame moves it on
// (components/fps/PlayerController.tsx).
import type { Vector3 } from 'three';
import { audio } from '@/lib/audio';
import { exposeDebug } from '@/lib/debugHooks';
import { SADDLE_Y } from '@/lib/horses';
import { clamp, wrapAngle } from '@/lib/math';
import { pick } from '@/lib/rng';
import { UNIT } from '@/lib/scale';
import { combatState, foesIn } from '../combat';
import { EYE_HEIGHT } from '../data/world';
import { isNpcRevealed, NPC_BY_ID } from '../data/npcs';
import { placeAt } from '../data/worlds';
import { GILBERT, OPPONENTS, outcomeWords, passWords, prizeFor, RICHARD, STEEDS_TOP, type Opponent } from '../data/tilt';
import { raidPlan } from '../directors/state';
import { yawTo } from '../facing';
import { groundYIn } from '../ground';
import { onKnockOut } from '../knockOutHooks';
import { playerState } from '../playerState';
import { dismountHorse, eyeHeight, horses, mountHorse, ridingState } from '../riding';
import { onSessionReset } from '../store/sessionHooks';
import { useGameStore, type GameState } from '../store/gameStore';
import { callOut } from '../subtitles';
import { across, HALF, meetAt, onCourse, paceAt, ridden, type End, type Mounted } from './course';
import { isListsClear, LISTS, LISTS_WORLD } from './grounds';
import { joustNow, useLists } from './now';
import { fallen, isDecided, landsAt, moveOn, newTilt, outcome, POINTS, UNSTEADY, wander, type Tilt } from './rules';

/** Richard's steed (components/world/Wildlife.tsx), which he lends to the player */
const STEED = 'horse2', STEEDS_HOME = placeAt(LISTS_WORLD, 'steed');
/** the middle of a rider's chest over the ground: 22.5 units over his soles */
const CHEST = SADDLE_Y + 22.5 * UNIT;
/** nobody jousts with a foe so near (metres) */
const FOES_NEAR = 45;
/** how fast the player's look goes back to where the horse goes, once the two have passed each other, and at whoever falls, or up
 *  into the sky (a second) */
const LOOKS_AHEAD = 2.2, LOOKS_BACK = 5;
/** so long the horse stands beside the player before it goes home (seconds) */
const STANDS = 10;
/** whoever has fallen lies there so long before they are on their feet again (seconds), and the eyes of the player so high */
const LIES = 1.6, ON_THE_SAND = 0.45;
/** how loud the hoofs of the player's horse are at its fastest */
const CANTERS = 0.5;

// ---- the offer ------------------------------------------------------------

/** What Richard asks, for whoever shows it: a title, a line, and what the button says and does; or why not now. */
export type TiltOffer = { title: string; words: string } & ({ button: string; accept: () => void } | { button?: undefined; accept?: undefined });

type Here = Pick<GameState, 'destination' | 'completedQuests' | 'buildings'>;

/** Whether he has something else to do: Gilbert does not ride in the lists while he leads a raid on the player's home. He leads
 *  those of no band and of neither house, from their warning on, and now and then one of a band without its captain
 *  (directors/raidDirector.ts). */
export function isCalledAway(foe: Opponent): boolean {
  const { source } = raidPlan;
  return foe === GILBERT && ((!!source && !source.house && !source.band) || foesIn(null).some(({ kind, raid }) => raid && kind === 'gilbert'));
}

/** what keeps the player from riding against him now, as he would say it */
function whyNot(st: Here, foe: Opponent): string | null {
  const isRichard = foe === RICHARD;
  if (isCalledAway(foe)) return 'I have to go. Somebody is waiting for me, and they do not know it yet.';
  if (!isListsClear(st.buildings)) return `You have built where the horses have to run. Clear the sand west of ${isRichard ? 'my' : "Richard's"} two pennants, and we can ride.`;
  if (foesIn(st.destination).some((e) => e.mob.state !== 'dying' && Math.hypot(e.mob.x - LISTS.x, e.mob.z - LISTS.z) < FOES_NEAR)) return 'There are foes about. Let us see to them first, and joust afterwards.';
  if (!horses[STEED]) return `${isRichard ? 'My' : "Richard's"} horse is not here yet. Give it a moment.`;
  return null;
}

/** whether he is there to be ridden against: Richard at his post, others where they wait on a feast day (feastDay.ts) */
const isThere = (foe: Opponent, { completedQuests }: Here): boolean => (
  foe === RICHARD ? isNpcRevealed(NPC_BY_ID[RICHARD.id], completedQuests) : useLists.getState().waiting.includes(foe)
);

/** What `who` asks of the player there and then, or null where there is no such thing to ask: those do whom one can ride against, at
 *  the Tourney Grounds, and nobody else anywhere. */
export function tiltOffer(st: Here, who = RICHARD.id): TiltOffer | null {
  const foe = OPPONENTS.find(({ id }) => id === who);
  if (!foe || st.destination !== LISTS_WORLD || joustNow() || !isThere(foe, st)) return null;
  const title = `Ride against ${foe.name}`, not = whyNot(st, foe);
  return not ? { title, words: not } : { title, words: foe.says.asks, button: 'Joust', accept: () => startTilt(foe) };
}

// ---- the joust --------------------------------------------------------------

const at = ({ x, z, yaw }: Mounted): Mounted => ({ x: LISTS.x + x, z: LISTS.z + z, yaw });
const gone = (tilt: Tilt, t: number, top: number): number => (tilt.part === 'ready' ? 0 : ridden(t, top));
/** where the player is, or his opponent, so many seconds into this part of it, and which way their horse goes */
export const rider = (tilt: Tilt, whose: 'mine' | 'his', t = tilt.at): Mounted => {
  const top = tilt.tops[whose === 'mine' ? 0 : 1], from: End = whose === 'mine' ? tilt.from : across(tilt.from);
  return at(onCourse(from, gone(tilt, t, top)));
};
/** how fast his horse goes (metres a second) */
export const hisPace = (tilt: Tilt): number => (tilt.part === 'rides' ? paceAt(tilt.at, tilt.tops[1]) : 0);
/** where somebody fell, and how long ago; null: he sits in the saddle */
export function fell(tilt: Tilt, whose: 'mine' | 'his'): (Mounted & { ago: number }) | null {
  if (!fallen(tilt)[whose]) return null;
  const when = meetAt(...tilt.tops);
  return { ...rider({ ...tilt, part: 'rides' }, whose, when), ago: tilt.at - when };
}

const chestOf = ({ x, z }: Mounted) => ({ x, y: groundYIn(LISTS_WORLD, x, z) + CHEST, z });
const eyesOf = ({ x, z }: Mounted) => ({ x, y: groundYIn(LISTS_WORLD, x, z) + SADDLE_Y + EYE_HEIGHT, z });
interface Look { yaw: number; pitch: number }
/** which way the player's opponent is, so many seconds into this part of it */
function towards(tilt: Tilt, t: number): Look {
  const eyes = eyesOf(rider(tilt, 'mine', t)), chest = chestOf(rider(tilt, 'his', t));
  return { yaw: yawTo(eyes, chest), pitch: Math.atan2(chest.y - eyes.y, Math.hypot(chest.x - eyes.x, chest.z - eyes.z)) };
}
/** How far the player's look is carried round from one moment to another. It stays on whoever they ride at of itself, as near
 *  as they have put it; what is left to them is the lance, which wanders. */
function carried(tilt: Tilt, from: number, to: number, unsteady: number): Look {
  const a = towards(tilt, from), b = towards(tilt, to), w = wander(from, tilt.seed), v = wander(to, tilt.seed);
  return { yaw: wrapAngle(b.yaw - a.yaw) + (v.yaw - w.yaw) * unsteady, pitch: b.pitch - a.pitch + (v.pitch - w.pitch) * unsteady };
}

/** the look the player had at the end of the last frame */
let before: Look | null = null;

/** The two mount, at either end of the rail. */
export function startTilt(foe: Opponent): void {
  const st = useGameStore.getState();
  if (joustNow() || whyNot(st, foe)) return;
  if (ridingState.horseId !== STEED) mountHorse(STEED);
  if (ridingState.horseId !== STEED) return;
  const tilt = newTilt([STEEDS_TOP, foe.top], foe.skill, Math.random() * 100), { x, z } = rider(tilt, 'mine');
  playerState.pendingTeleport = { x, z, yaw: towards(tilt, 0).yaw };
  before = null;
  useLists.setState({ joust: { foe, tilt } });
  st.setPanel('none');
  st.notify('Look at where your lance is to land. {block} holds your shield up, but then the lance is less steady.');
  callOut(foe.name, foe.says.before[0]);
}

/** Whoever has lent the player a horse has it back, and is where he was. (The horse goes home once it has stood a while: not at once,
 *  and through whoever has just been thrown from it. From the far side of the rail it goes round the end of that first.) */
function clearLists(): void {
  before = null;
  ridingState.heading = ridingState.thrown = null;
  if (joustNow()) {
    useLists.setState({ joust: null });
    audio.setLoop('canter', 0);
  }
  const steed = horses[STEED];
  if (!steed || steed.mounted) return;
  const [tx, tz] = (steed.x < LISTS.x) === (STEEDS_HOME.x < LISTS.x) ? [STEEDS_HOME.x, STEEDS_HOME.z] : [LISTS.x, LISTS.z + (steed.z < LISTS.z ? -HALF : HALF) / 2];
  Object.assign(steed, { out: false, homeX: STEEDS_HOME.x, homeZ: STEEDS_HOME.z, tx, tz, pause: STANDS });
}

/** It is over; or it is broken off before that, because the player has left it, or has built there. */
export function endTilt(brokenOff?: 'left' | 'built'): void {
  const joust = joustNow();
  if (!joust) return;
  const { foe, tilt } = joust, st = useGameStore.getState(), how = outcome(tilt), { mine, his } = fallen(tilt);
  if (ridingState.active) {
    const { x, z, yaw } = rider(tilt, 'mine');
    dismountHorse(x, z, yaw);
    audio.play('graze', 0.5);
  }
  clearLists();
  if (brokenOff) {
    callOut(foe.name, foe.says[brokenOff]);
    return;
  }
  const { gold, xp, standing } = prizeFor(how, foe);
  st.notify(outcomeWords(how, foe, gold), how !== 'lost', 'spear');
  if (gold) st.addItems({ gold }, 'grant');
  st.addXp('combat', xp);
  if (NPC_BY_ID[foe.id]) st.addReputation(foe.id, standing);
  if (how === 'won') st.recordEvent('joust', foe.name);
  audio.play(how === 'lost' ? 'thud' : 'horn', 0.6);
  callOut(foe.name, pick(foe.says.after[how][mine || his ? 'down' : 'up']));
}

/** the two have met */
function struck({ foe, tilt }: { foe: Opponent; tilt: Tilt }): void {
  const st = useGameStore.getState(), { mine, his } = tilt.met!;
  st.notify(passWords(tilt.met!, tilt.points, foe), POINTS[mine] > 0, 'spear');
  if (mine !== 'miss' || his !== 'miss') audio.play('thud', 0.9);
  if (POINTS[mine]) st.bumpErrand('joust', 'any', 1); // (an errand of his and one of the Order count them)
  if (his !== 'miss') combatState.flash = his === 'shield' ? 0.15 : 0.4;
  if (fallen(tilt).mine && ridingState.active) {
    const { x, z, yaw } = rider(tilt, 'mine');
    dismountHorse(x, z, yaw);
  }
}

/** The next `dt` seconds of it: where the player is on their horse, and which way they look, unless they look round themselves
 *  (`pos` is their eyes). In place of walking (components/fps/PlayerController.tsx). */
export function rideTheLists(pos: { current: Vector3 }, yaw: { current: number }, pitch: { current: number }, dt: number): void {
  const joust = joustNow();
  if (!joust) return;
  const { tilt } = joust, was = tilt.at, isMeeting = tilt.part === 'rides' && !tilt.met, unsteady = combatState.blocking ? UNSTEADY : 1;
  const { destination, buildings } = useGameStore.getState();
  if (destination !== LISTS_WORLD || (!ridingState.active && !tilt.met)) { clearLists(); return; }
  if (!isDecided(tilt) && !isListsClear(buildings)) { endTilt('built'); return; }
  // (what walking would see to. A dodge pressed on the sand is none once they are up again)
  combatState.galloping = combatState.sprinting = combatState.dodgeQueued = false;
  const look = before ?? { yaw: yaw.current, pitch: pitch.current }, turned = { yaw: wrapAngle(yaw.current - look.yaw), pitch: pitch.current - look.pitch };
  const headed = rider(tilt, 'mine').yaw;

  const signal = moveOn(tilt, dt, {
    lance: (share) => {
      const when = meetAt(...tilt.tops), on = carried(tilt, was, when, unsteady);
      return landsAt(eyesOf(rider(tilt, 'mine', when)), { yaw: look.yaw + turned.yaw * share + on.yaw, pitch: look.pitch + turned.pitch * share + on.pitch }, chestOf(rider(tilt, 'his', when)));
    },
    shielded: combatState.blocking,
    roll: Math.random,
  });
  if (signal === 'over') { endTilt(); return; }
  if (signal === 'rides') audio.play('horn', 0.7);
  if (signal === 'met') struck(joust);
  if (signal === 'again') callOut(joust.foe.name, joust.foe.says.before[tilt.pass - 1]);

  audio.setLoop('canter', tilt.part === 'rides' && ridingState.active ? CANTERS * (paceAt(tilt.at, tilt.tops[0]) / tilt.tops[0]) : 0);

  const mine = rider(tilt, 'mine'), down = fell(tilt, 'mine'), his = fell(tilt, 'his');
  const spot = down ?? mine, ground = groundYIn(LISTS_WORLD, spot.x, spot.z);
  if (isMeeting) {
    const on = carried(tilt, was, tilt.met ? meetAt(...tilt.tops) : tilt.at, unsteady);
    yaw.current += on.yaw;
    pitch.current += on.pitch;
  } else if (tilt.part === 'rides' && tilt.met) {
    // (on with the horse, or back at whoever fell off his)
    const to = his && !down ? yawTo(mine, his) : spot.yaw, by = Math.min(1, dt * (his || down ? LOOKS_BACK : LOOKS_AHEAD));
    if (!his && !down) yaw.current += wrapAngle(mine.yaw - headed);
    yaw.current += wrapAngle(to - yaw.current) * by;
    const up = down && down.ago < LIES ? 0.75 : his ? -0.12 : 0;
    pitch.current += (up - pitch.current) * by;
  }
  pitch.current = clamp(pitch.current, -1.4, 1.4);
  ridingState.heading = down ? null : mine.yaw;
  ridingState.thrown = down && ON_THE_SAND + (EYE_HEIGHT - ON_THE_SAND) * clamp((down.ago - LIES) / 0.8, 0, 1);
  pos.current.set(spot.x, ground + eyeHeight(), spot.z);
  before = { yaw: yaw.current, pitch: pitch.current };
}

onSessionReset(clearLists);
onKnockOut(clearLists);

exposeDebug('__kktilt', { now: joustNow, start: (who = RICHARD.id) => startTilt(OPPONENTS.find(({ id }) => id === who) ?? RICHARD), end: () => endTilt('left'), LISTS });
