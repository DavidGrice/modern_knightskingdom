// When something happens on the open road. Travelers are always about (passers.ts); now and then, once the player has been
// out there for a while, there is a meeting (deck/): first after a few minutes, then every now and again, sooner for one
// who is on the move than for one who stands and chops wood. Never two at once, never beside something larger (a raid, a
// siege, a dragon) nor in a joust or where there is a feast day for one, never within the player's own walls, and never before their eyes.
//
// components/encounters/Roads.tsx steps this in the world's own frame, and draws whoever is there.
import { exposeDebug } from '@/lib/debugHooks';
import { foesIn } from '../combat';
import { insideWalls } from '../fort';
import { afoot } from '../inPlay';
import { onKnockOut } from '../knockOutHooks';
import { majorEventOn } from '../majorEvents';
import { playerState } from '../playerState';
import { standingHauls } from '../plunder';
import { onSessionReset } from '../store/sessionHooks';
import { useGameStore, type GameState } from '../store/gameStore';
import { areListsDressed, joustNow } from '../tilt/now';
import { DECK } from './deck';
import { isAbove, stepFolk, stepThing, useRoad } from './folk';
import { forgetKeepers, isKept, stepKeepers } from './keepers';
import { roadNow } from './now';
import { forgetPassers, stepPassers } from './passers';
import { pickMeeting } from './picker';
import { Scene, STEP } from './scene';
import { away, berthNear, level, wayside } from './spots';
import { closeTalk } from './talk';
import type { Berth, Meeting } from './types';
import { fromAnyWay, traveled } from './ways';

/** seconds in the open before the first meeting of a session, and from one to the next */
const FIRST = 100, BETWEEN: [number, number] = [170, 330];
/** with no room for one here and now, it is tried again so soon */
const AGAIN = 8;
/** what a second counts for one who stands still */
const STANDING = 0.35;
/** at home the road is the open country within so many metres of it, but not the first so many from the middle of the homestead */
const BY_THE_ROAD = 45, AT_HOME = 24;
/** how near the player it is set up: at home, and in the other worlds (whose walkers' map reaches no further) */
const SET_UP = { home: [34, 78], away: [26, 45] } as const;
/** a meeting left behind is over, so far off */
const LEFT_BEHIND = { home: 115, away: 70 };
/** foes within this: not now */
const FOES_NEAR = 40;
let world: string | null | undefined, scene: Scene | null = null, wait = FIRST, since = 0;

const untilNext = (): number => BETWEEN[0] + Math.random() * (BETWEEN[1] - BETWEEN[0]);

function clear(forgotten = false): void {
  scene?.drop(forgotten);
  scene = null;
  forgetPassers();
  forgetKeepers();
  if (useRoad.getState().talk) closeTalk();
}

/** whether the player is out where people come by: not up in a castle, nor on its bridge, where nobody can come to them */
export function inTheOpen(st: Pick<GameState, 'interior'>, where: string | null): boolean {
  if (st.interior || !traveled(where) || isAbove(where)) return false;
  const { x, z } = playerState;
  return where !== null || (Math.hypot(x, z) > AT_HOME && !insideWalls(x, z) && fromAnyWay(null, x, z) < BY_THE_ROAD);
}

const quiet = (where: string | null): boolean => !majorEventOn() && !joustNow() && !areListsDressed() && !foesIn(where).some((e) => Math.hypot(e.mob.x - playerState.x, e.mob.z - playerState.z) < FOES_NEAR);

/** sets a meeting up, if there is room for it here and now */
export function begin(meeting: Meeting | null): boolean {
  const where = useGameStore.getState().destination ?? null;
  const fit = (at: Berth) => (!meeting?.level || level(where, at)) && (!meeting?.room || wayside(where, at, meeting.room) !== null);
  const at = meeting && berthNear(where, where === null ? SET_UP.home : SET_UP.away, Math.random, fit);
  if (!at) return false;
  scene?.drop();
  scene = new Scene(meeting, at);
  return true;
}

export function stepRoads(dt: number): void {
  const st = useGameStore.getState(), where = st.destination ?? null;
  if (where !== world) { if (scene) wait = untilNext(); clear(); world = where; }
  if (st.interior || !(traveled(where) || isKept(where))) return;
  const { folk, things } = useRoad.getState();
  for (const f of folk) stepFolk(f, dt);
  for (const t of things) stepThing(t);
  // (where there are people of its own, nobody else comes by)
  if (isKept(where)) { stepKeepers(where, dt); return; }
  if ((since += dt) < STEP) return;
  const passed = since;
  since = 0;

  // (whatever is larger has the road to itself: who is not in the middle of something goes home)
  if (scene && majorEventOn() && !scene.fighting && !scene.talking) scene.end();
  if (scene && (!scene.step() || away(scene.at) > (where === null ? LEFT_BEHIND.home : LEFT_BEHIND.away) && !scene.folkNear(LEFT_BEHIND.away))) {
    scene.drop();
    scene = null;
    wait = untilNext();
  }
  if (!afoot(st)) return;
  stepPassers(where, passed);
  if (scene || !inTheOpen(st, where) || (wait -= passed * (playerState.speed > 0.5 ? 1 : STANDING)) > 0) return;
  wait = AGAIN;
  if (quiet(where)) begin(pickMeeting(DECK, roadNow(st)));
}

const startAfresh = () => { clear(true); world = undefined; wait = FIRST; since = 0; };
onSessionReset(startAfresh);
// (the blow that felled the player took all foes with it: whoever stood by has gone too)
onKnockOut(() => { scene?.playerFell(); clear(); wait = BETWEEN[0]; });

// (what somebody walks off with is on them until they are out of sight, and a save must not lose it: plunder.ts)
standingHauls.of.road = () => scene?.out;

exposeDebug('__kkroads', {
  state: () => ({ world, wait, scene: scene?.meeting.id ?? null, at: scene?.at ?? null, folk: useRoad.getState().folk, things: useRoad.getState().things, talk: useRoad.getState().talk }),
  begin: (id: string) => begin(DECK.find((m) => m.id === id) ?? null),
  soon: () => { wait = 0; },
});
