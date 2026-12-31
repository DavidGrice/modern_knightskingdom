// The trials: each challenge ground's own small contest, which can be run again and again beside Richard's voiced challenge,
// the ground's main business. The contests themselves are in buildChallenge.ts (raise so many pieces in time) and
// challengeModes.ts (gather, defend the plot, run the rings), and ChallengeRunner.tsx carries them on. This is the one
// table of which ground runs which, how its start is offered (offers.ts) and what starting it says. A leaf: no store import.
import { BUILD_CHALLENGE_ID, BUILD_CHALLENGE_TARGET, BUILD_CHALLENGE_TIME_MS, buildChallengeState, startBuildChallenge } from './buildChallenge';
import {
  DEFEND_TIME_MS, GATHER_TARGET_COUNT, GATHER_TIME_MS, JOUST_RING_ACTIVE_MS, JOUST_RING_COUNT,
  defendChallengeState, gatherChallengeState, isDefendChallenge, isGatherChallenge, isJoustChallenge, joustChallengeState,
  startDefendChallenge, startGatherChallenge, startJoustChallenge, type IsFree,
} from './challengeModes';
import type { MarkName } from '@/lib/marks';

export type TrialKind = 'build' | 'gather' | 'defend' | 'joust';

/** each minigame as it is offered, and the word as it starts */
export const TRIALS: Record<TrialKind, { mark: MarkName; words: string; more: string; toast: string }> = {
  build: {
    mark: 'hammer',
    words: 'Ring the bell',
    more: `Build ${BUILD_CHALLENGE_TARGET} pieces in ${BUILD_CHALLENGE_TIME_MS / 1000} seconds`,
    toast: `The bell rings! Place and build ${BUILD_CHALLENGE_TARGET} pieces in ${BUILD_CHALLENGE_TIME_MS / 1000} seconds.`,
  },
  gather: {
    mark: 'herb',
    words: 'Run the gathering race',
    more: `Reach ${GATHER_TARGET_COUNT} markers in ${GATHER_TIME_MS / 1000} seconds`,
    toast: `Go! Reach ${GATHER_TARGET_COUNT} markers in ${GATHER_TIME_MS / 1000} seconds.`,
  },
  defend: {
    mark: 'shield',
    words: 'Raise the banner',
    more: `Keep your foes away from it for ${DEFEND_TIME_MS / 1000} seconds`,
    toast: `The banner is up! Keep your foes away from it for ${DEFEND_TIME_MS / 1000} seconds.`,
  },
  joust: {
    mark: 'horse',
    words: 'Run the ring race',
    more: `Ride or run through ${JOUST_RING_COUNT} rings while they are gold`,
    toast: `Go! The first ring stands gold beside the road, in the north. After it each of the ${JOUST_RING_COUNT} is gold for ${JOUST_RING_ACTIVE_MS / 1000} seconds: the sooner you are through, the better.`,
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

/** start the ground's minigame (`isFree`: where nothing stands in its way there), as its own panel's button always did; returns what to say (null: none here) */
export function startTrial(ground: string, isFree?: IsFree): string | null {
  const kind = trialOf(ground);
  if (kind === 'build') startBuildChallenge();
  else if (kind === 'gather') startGatherChallenge(ground, isFree);
  else if (kind === 'defend') startDefendChallenge(ground);
  else if (kind === 'joust') startJoustChallenge(ground, isFree);
  return kind ? TRIALS[kind].toast : null;
}

/** whether the ground's minigame is under way (Richard's challenge holds its story meanwhile: game/campaign.ts) */
export function trialRunning(ground: string): boolean {
  const kind = trialOf(ground);
  if (kind === 'build') return buildChallengeState.active;
  const state = kind === 'gather' ? gatherChallengeState : kind === 'defend' ? defendChallengeState : kind === 'joust' ? joustChallengeState : null;
  return !!state && state.active && state.destId === ground;
}
