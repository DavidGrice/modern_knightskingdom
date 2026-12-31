'use client';
// Cedric's Siege: the gates that decide when Cedric's homestead siege can
// roll, when the existing camp-duel trigger has earned the right to become
// his real final stand instead of one more fight he walks away from (see
// combat.ts's `finalStand` flag and game/enemyAi/movement.ts's flee-guard), and — Wave 38
// (A1) — when a jailed Cedric has served enough time to break free for a
// scaling rematch (`cedricJailbreakAllowed` below; see store/slices/storySlice.ts's
// freeCedric/markCedricDefeated for what "jailed" now actually means).
//
// Leaf module, same role as raiderRam.ts / difficulty.ts's own consumers:
// reads the store one-directionally, nothing in the store imports this, so
// there is no cycle.
import { useGameStore } from './store/gameStore';
import { useEnemyStore } from './combat';
import { onSessionReset } from './store/sessionHooks';
import { CEDRIC_REVEAL_QUEST, inCedricsCamp } from './data/world';
import { CEDRIC_SIEGE_TIER, difficultyState } from './difficulty';
import { exposeDebug } from '@/lib/debugHooks';
import { registerMajorEvent } from './majorEvents';

// The store's state type, derived, as difficulty.ts does (gameStore exports it as `GameState` since CLN-07; it did
// not when this was written).
type GameState = ReturnType<typeof useGameStore.getState>;

/** camp revealed, currently at large (not jailed — see freeCedric below for
 *  how he gets back out), and not his own sworn ally — the shared condition
 *  every Cedric-arc gate below builds on */
function cedricArcEligible(st: GameState): boolean {
  return st.completedQuests.includes(CEDRIC_REVEAL_QUEST) && !st.defeatedCedric && st.alliance !== 'cedric';
}

/** may tonight's roll bring his war party down on the homestead at all? */
export function cedricSiegeAllowed(st: GameState): boolean {
  return cedricArcEligible(st) && difficultyState.tier >= CEDRIC_SIEGE_TIER;
}

/** Wave 38 (A1): once jailed, how many in-game days must pass before he can
 *  break free for a rematch — long enough that recapture reads as a real
 *  event, not something rolled for again the very next night. */
const CEDRIC_JAILBREAK_COOLDOWN_DAYS = 3;

/** may tonight's roll spring him from his cell? Requires him currently being
 *  IN custody (`defeatedCedric`, which Wave 38 repurposes from "permanently
 *  dead" to "currently jailed" — see storySlice.ts's freeCedric/
 *  markCedricDefeated) and the cooldown since his capture having elapsed. */
export function cedricJailbreakAllowed(st: GameState): boolean {
  return st.defeatedCedric && !st.war.ending && st.dayCount - st.cedricCapturedAtDay >= CEDRIC_JAILBREAK_COOLDOWN_DAYS;
}

/** cross-component signalling, same pattern as dragonAir/raiderRamState */
export const cedricWarState = {
  active: false,        // the homestead siege is running
  finalStandActive: false, // the final stand is running
  reinforced: false,    // final stand's one-time wave-2 already spawned
};

// CLN-04 · the runner (CedricSiege.tsx) only clears these from its own end(); quitting
// to the menu mid-siege left `active` set, which gates BOTH future sieges and the
// final stand (`!cedricWarState.active`) for the rest of the tab.
onSessionReset(() => {
  cedricWarState.active = false;
  cedricWarState.finalStandActive = false;
  cedricWarState.reinforced = false;
});

// G-04 · his siege of the homestead and his final stand are each a major event (majorEvents.ts)
registerMajorEvent('cedricSiege', () => cedricWarState.active);
registerMajorEvent('cedricFinalStand', () => cedricWarState.finalStandActive);

/** may the camp duel become the real final stand? Requires having survived
 *  at least one homestead siege first — the direct expression of "vanquished
 *  here is not his final stand; that comes on his own map" — and that no
 *  homestead siege is currently in progress (never two active Cedric
 *  encounters at once). `cedricSieges` is a lifetime counter, so a jailbreak
 *  rematch does not re-require weathering another siege — Wave 38's own
 *  disclosed simplification versus his original one-time pacing. */
export function cedricFinalStandReady(st: GameState): boolean {
  return cedricArcEligible(st) && st.cedricSieges >= 1 && !cedricWarState.active;
}

/** Spawn Cedric for the camp duel — the ordinary skirmish he still walks
 *  away from, or (once cedricFinalStandReady) the real final stand with its
 *  own escort. Called from Parley.tsx alone since Wave 56 (every
 *  challenge goes through the parley first; the direct-spawn branch
 *  PlayerController once had is gone).
 *  Returns whether this spawn was the final stand, for the caller's own
 *  flavor text. */
export function startCedricDuel(st: GameState): boolean {
  const finalStand = cedricFinalStandReady(st);
  const cedric = inCedricsCamp(0, 1.5);
  useEnemyStore.getState().spawn('cedric', cedric.x, cedric.z, false, undefined, false, finalStand);
  if (finalStand) {
    cedricWarState.finalStandActive = true;
    cedricWarState.reinforced = false;
    const [gilbert, bandit] = [inCedricsCamp(2, -1), inCedricsCamp(-2, -1.5)];
    useEnemyStore.getState().spawn('gilbert', gilbert.x, gilbert.z, false);
    useEnemyStore.getState().spawn('bandit', bandit.x, bandit.z, false);
  }
  return finalStand;
}

exposeDebug('__kkCedricWar', cedricWarState);
