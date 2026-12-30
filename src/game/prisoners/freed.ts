// Whoever was a prisoner and is none any more, and goes: they are gone once nobody sees them. Whom the player lets go, or loses as he
// is struck down, runs. Whom he sends on their way from the jail (fate.ts) walks to the road. (Who breaks out is a foe: breakout.ts.)
import { roadEntry } from '../data/road';
import { flee, go, removeFolk } from '../encounters/folk';
import { WALK } from '../encounters/scene';
import { canGo } from '../encounters/spots';
import type { Folk } from '../encounters/types';
import { onSessionReset } from '../store/sessionHooks';

/** so fast do they run (metres a second) */
const RUNS = 4.6;

let free: Folk[] = [];

export function runsOff(f: Folk): void {
  free.push(f);
  f.held = undefined;
  f.gesture = undefined;
  flee(f, RUNS);
}
export function walksOff(f: Folk): void {
  free.push(f);
  go(f, [roadEntry()], WALK, () => flee(f, WALK));
}

/** ...in the world the player is in now */
export function stepFreed(where: string | null): void {
  const gone = free.filter((f) => f.region !== where || canGo(where, f));
  if (!gone.length) return;
  free = free.filter((f) => !gone.includes(f));
  removeFolk(gone);
}

onSessionReset(() => { removeFolk(free); free = []; });
