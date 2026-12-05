// G-12a · the Trials: each challenge ground's minigame (OD-03 A — Richard's voiced challenge is the grounds' main
// mode, and the minigames stay replayable from a 'Trials' entry at every ground). The minigames themselves are
// unchanged and stay where they were: the Build Race of buildChallenge.ts, and challengeModes.ts's Gather Race,
// Defend the Plot and Joust Gauntlet, which ChallengeRunner.tsx ticks by ground as before. This is the one table of
// which ground runs which, how its start is offered, and what starting it says — what components/hud/TrialsEntry.tsx
// opens. A leaf: no store import.
import { BUILD_CHALLENGE_ID, BUILD_CHALLENGE_TARGET, BUILD_CHALLENGE_TIME_MS, buildChallengeState, startBuildChallenge } from './buildChallenge';
import {
  DEFEND_TIME_MS, GATHER_TARGET_COUNT, GATHER_TIME_MS, JOUST_RING_COUNT, JOUST_TIME_MS,
  defendChallengeState, gatherChallengeState, isDefendChallenge, isGatherChallenge, isJoustChallenge, joustChallengeState,
  startDefendChallenge, startGatherChallenge, startJoustChallenge,
} from './challengeModes';

export type TrialKind = 'build' | 'gather' | 'defend' | 'joust';

/** each minigame's start button and the word as it starts — the ones its panel always had */
export const TRIALS: Record<TrialKind, { label: string; toast: string }> = {
  build: {
    label: `🔔 Ring the Bell — Raise ${BUILD_CHALLENGE_TARGET} in ${BUILD_CHALLENGE_TIME_MS / 1000}s`,
    toast: `The bell rings — raise ${BUILD_CHALLENGE_TARGET} pieces in ${BUILD_CHALLENGE_TIME_MS / 1000}s!`,
  },
  gather: {
    label: `🌿 Start the Gather Race — ${GATHER_TARGET_COUNT} in ${GATHER_TIME_MS / 1000}s`,
    toast: `Gather ${GATHER_TARGET_COUNT} markers in ${GATHER_TIME_MS / 1000}s!`,
  },
  defend: {
    label: `🛡️ Defend the Plot — Hold ${DEFEND_TIME_MS / 1000}s`,
    toast: `Raise the banner — defend the plot for ${DEFEND_TIME_MS / 1000}s!`,
  },
  joust: {
    label: `🏇 Ready the Lance — ${JOUST_RING_COUNT} Rings in ${JOUST_TIME_MS / 1000}s`,
    toast: `Ready the lance — clear ${JOUST_RING_COUNT} rings in ${JOUST_TIME_MS / 1000}s!`,
  },
};

/** the minigame a ground runs — ChallengeRunner's dispatch, by the same tests (null: not a challenge ground) */
export function trialOf(ground: string | null): TrialKind | null {
  if (ground === BUILD_CHALLENGE_ID) return 'build';
  if (isGatherChallenge(ground)) return 'gather';
  if (isDefendChallenge(ground)) return 'defend';
  if (isJoustChallenge(ground)) return 'joust';
  return null;
}

/** start the ground's minigame, as its own panel's button always did; returns what to say (null: none here) */
export function startTrial(ground: string): string | null {
  const kind = trialOf(ground);
  if (kind === 'build') startBuildChallenge();
  else if (kind === 'gather') startGatherChallenge(ground);
  else if (kind === 'defend') startDefendChallenge(ground);
  else if (kind === 'joust') startJoustChallenge(ground);
  return kind ? TRIALS[kind].toast : null;
}

/** whether the ground's minigame is under way (Richard's challenge holds its story meanwhile: game/campaign.ts) */
export function trialRunning(ground: string): boolean {
  const kind = trialOf(ground);
  if (kind === 'build') return buildChallengeState.active;
  const state = kind === 'gather' ? gatherChallengeState : kind === 'defend' ? defendChallengeState : kind === 'joust' ? joustChallengeState : null;
  return !!state && state.active && state.destId === ground;
}
