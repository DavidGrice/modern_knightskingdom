// What is going on, for the one banner at the top of the view. One thing is cried out at a time, the first there is of these:
// an honor bestowed, raiders on their way, the siege of a stronghold or the storming of a camp, the stand to be made in the
// Crypt, the trial of a challenge ground. Words may name controls in braces (inputMode.ts).
import { knownBand } from '@/game/hideouts';
import { BUILD_CHALLENGE_TARGET, buildChallengeState } from '@/game/buildChallenge';
import {
  DEFEND_START_HP, GATHER_TARGET_COUNT, JOUST_RING_COUNT, defendChallengeState, gatherChallengeState, joustChallengeState,
} from '@/game/challengeModes';
import { gameClock, secondsUntil } from '@/game/clock';
import { sidesNamed } from '@/game/directors/approach';
import { raidPlan } from '@/game/directors/state';
import { SURVIVE_DURATION_MS, dungeonState } from '@/game/dungeon';
import { assaultWords } from '@/game/hideoutAssault';
import type { GameState } from '@/game/store/gameStore';
import { siegeWords } from '@/game/strongholdSiege';
import { castleWords } from '@/game/castleSiege';
import { contest } from '@/game/wilds/contest';
import { trialOf, trialRunning, type TrialKind } from '@/game/trials';
import { clamp01, percent } from '@/lib/math';
import { capital } from '@/lib/words';

export interface Cry {
  title: string;
  words?: string;
  /** seconds until it is here */
  until?: number;
  /** seconds it still goes on */
  left?: number;
  /** how far it has got, or how much there still is of what is fought over (0 to 1) */
  share?: number;
  /** nobody is to miss it, whatever else they are being told */
  urgent?: boolean;
}

const TRIAL: Record<TrialKind, () => Cry> = {
  build: () => {
    const { built, deadline } = buildChallengeState;
    return { title: `Build ${BUILD_CHALLENGE_TARGET} pieces`, words: `${built} of ${BUILD_CHALLENGE_TARGET} built`, left: secondsUntil(deadline), share: built / BUILD_CHALLENGE_TARGET };
  },
  gather: () => {
    const { points, deadline } = gatherChallengeState;
    const got = points.filter((p) => p.collected).length;
    return { title: 'Reach the markers', words: `${got} of ${GATHER_TARGET_COUNT} reached`, left: secondsUntil(deadline), share: got / GATHER_TARGET_COUNT };
  },
  defend: () => {
    const { plotHp, deadline } = defendChallengeState;
    return { title: 'Hold the banner', words: 'Keep your foes away from it', left: secondsUntil(deadline), share: plotHp / DEFEND_START_HP };
  },
  joust: () => {
    const { ringIndex, precisionSum, hits, deadline } = joustChallengeState;
    const ring = `Ring ${Math.min(ringIndex + 1, JOUST_RING_COUNT)} of ${JOUST_RING_COUNT}`;
    return {
      title: 'Run through the rings',
      words: hits ? `${ring}, ${percent(precisionSum / Math.max(1, ringIndex))} precision` : ring,
      left: secondsUntil(deadline),
      share: ringIndex / JOUST_RING_COUNT,
    };
  },
};

/** what there is to cry out to the player where they are, or null */
export function eventOf(st: Pick<GameState, 'ceremony' | 'destination' | 'hideouts'>): Cry | null {
  const { ceremony, destination } = st;
  if (ceremony) {
    return 'rank' in ceremony
      ? { title: ceremony.rank, words: 'King Leo gives you a new rank' }
      : { title: ceremony.title, words: ceremony.words ?? "King Leo knights you for the last of Richard's challenges" };
  }
  if (!destination) {
    if (raidPlan.incoming <= 0) return null;
    const band = knownBand(raidPlan.source, st.hideouts);
    return {
      title: `${band ? capital(band) : 'Raiders'} on the road`,
      words: `They come from ${sidesNamed(raidPlan.sides)}`,
      until: raidPlan.incoming,
      urgent: true,
    };
  }
  const fight = siegeWords(destination) ?? castleWords(destination) ?? assaultWords(destination);
  if (fight) return fight;
  const { on, done, deadline: end } = contest;
  if (on) return { title: on.title, words: `${done} of ${on.spots.length} ${on.marks}`, left: secondsUntil(end), share: done / on.spots.length };
  const stand = dungeonState.layout?.rooms.find((room) => room.objective === 'survive' && room.surviveDeadline > 0 && !room.cleared);
  if (stand) {
    const left = (stand.surviveDeadline - gameClock.now()) / SURVIVE_DURATION_MS;
    return { title: 'Hold the line', words: 'They come until the time is up', left: secondsUntil(stand.surviveDeadline), share: clamp01(1 - left) };
  }
  return trialRunning(destination) ? TRIAL[trialOf(destination)!]() : null;
}
