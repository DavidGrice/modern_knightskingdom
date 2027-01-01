// The prisoner whom the player leads, out in the world: one of the folk of the open road (encounters/folk.ts), hands bound before
// them, who keeps behind the player. That there is one, and who, is in the save (store/slices/prisonerSlice.ts); where they are
// is not. So wherever the player turns up, through a journey or a load, they stand beside him again. They wait outside of a
// house, and do not come along under the ground, into a ring or onto a challenge ground: they are there again afterwards.
import { exposeDebug } from '@/lib/debugHooks';
import { standUp, type Knock } from '../combat/knockdown';
import { addFolk, gesture, isAbove, isOpen, removeFolk, useRoad } from '../encounters/folk';
import type { Folk, Spot } from '../encounters/types';
import { traveled } from '../encounters/ways';
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { onCrossing } from '../realm/crossing';
import { onSessionReset } from '../store/sessionHooks';
import type { Prisoner } from '../types';
import { runsOff } from './freed';
import { goesIn } from './inmates';
import { ledOne, lookOf } from './rules';

/** farther from the player than this they have lost him, on his horse as like as not, and are beside him again (metres) */
const LOST = 45;
/** how far behind him they turn up, and all round him if there is no room there */
const BEHIND = 2.2, ROUND = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, Math.PI];
/** how long it takes to get up from the ground with one's hands bound (seconds) */
const GETS_UP_IN = 2.4;

let led: { folk: Folk; id: number } | null = null;

// (over the edge of a place they come along on their own feet)
onCrossing((to) => { if (led) led.folk.region = to; });

export const ledFolk = (): Folk | null => led?.folk ?? null;

function lead(p: Prisoner, at: Spot, where: string | null, yaw?: number): Folk {
  drop();
  const folk = addFolk({ name: p.name, what: 'your prisoner', look: lookOf(p), held: 'bound' }, at, where, yaw, { do: 'follow', pace: 0 });
  led = { folk, id: p.id };
  return folk;
}
function drop(): void {
  if (led) removeFolk([led.folk]);
  led = null;
}

/** somebody bound where they lay gets up there, and follows */
export function leadFrom({ x, z, yaw }: Spot & { yaw: number }, how: Knock['how']): void {
  const st = useGameStore.getState(), p = ledOne(st.prisoners);
  if (!p) return;
  const { clip, ...play } = standUp(how, GETS_UP_IN);
  gesture(lead(p, { x, z }, st.destination ?? null, yaw), clip, GETS_UP_IN, play);
}

/** a place beside the player: behind his back, if there is room */
function besidePlayer(where: string | null): Spot {
  const { x, z, yaw } = playerState;
  const spots = ROUND.map((turn) => ({ x: x + Math.sin(yaw + turn) * BEHIND, z: z + Math.cos(yaw + turn) * BEHIND }));
  return spots.find((at) => isOpen(where, at.x, at.z)) ?? { x, z };
}

/** One look at whom the player leads, and whether they are where they should be (step.ts). */
export function stepLed(): void {
  const st = useGameStore.getState(), p = ledOne(st.prisoners), where = st.destination ?? null;
  if (led && led.id !== p?.id) {
    const { folk, id } = led;
    led = null;
    const locked = st.prisoners.find((one) => one.id === id);
    if (folk.region !== where) removeFolk([folk]);
    else if (locked) goesIn(locked, folk);
    else runsOff(folk);
  }
  if (!p || !traveled(where)) { drop(); return; }
  if (st.interior || isAbove(where)) return;
  const isHere = led && led.folk.region === where && useRoad.getState().folk.includes(led.folk)
    && Math.hypot(led.folk.x - playerState.x, led.folk.z - playerState.z) < LOST;
  if (!isHere) lead(p, besidePlayer(where), where);
}

onSessionReset(drop);

exposeDebug('__kkled', { folk: ledFolk });
