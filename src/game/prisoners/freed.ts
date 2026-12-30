// Whoever was a prisoner and is free: they run, and are gone once nobody sees them. The player let them go, or was struck down, or
// the jail they sat in does not stand any more.
import { isCaptainOut } from '../combat/captain';
import { flee, removeFolk } from '../encounters/folk';
import { canGo } from '../encounters/spots';
import type { Folk } from '../encounters/types';
import { useGameStore } from '../store/gameStore';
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

/** ...in the world the player is in now */
export function stepFreed(where: string | null): void {
  const gone = free.filter((f) => f.region !== where || canGo(where, f));
  if (!gone.length) return;
  free = free.filter((f) => !gone.includes(f));
  removeFolk(gone);
}

onSessionReset(() => { removeFolk(free); free = []; });

// (whatever brought the jail down, and wherever the player is)
useGameStore.subscribe((s, before) => { if (s.buildings !== before.buildings) s.jailsHold(isCaptainOut); });
