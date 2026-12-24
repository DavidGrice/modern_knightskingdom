'use client';
// Wave 13 · Timed Build Challenge — the live countdown for the one challenge
// ground that has the mechanic (game/buildChallenge.ts), gated the same way
// ClaimBanner.tsx gates its own button (only shown at the right destination,
// hidden while paused/building/a panel is open). G-12a · its start button is
// the ground's Trials entry's now (TrialsEntry.tsx, game/trials.ts).
import { useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import {
  buildChallengeState, BUILD_CHALLENGE_ID, BUILD_CHALLENGE_TARGET, BUILD_CHALLENGE_TIME_MS,
} from '@/game/buildChallenge';
import { useRafPoll } from './useRafPoll';
import { gameClock } from '@/game/clock';

export default function BuildChallengePanel() {
  const destination = useGameStore((s) => s.destination);
  const paused = useGameStore((s) => s.paused);
  const buildMode = useGameStore((s) => s.buildMode);
  const panel = useGameStore((s) => s.panel);
  // buildChallengeState is a plain leaf module (not store/React state, same
  // pattern as dungeonState/fishingState) — poll it on a rAF throttle the
  // same way DungeonStatus.tsx already does for its own non-reactive read.
  const [, setTick] = useState(0);
  useRafPoll(100, () => setTick((n) => n + 1));

  if (destination !== BUILD_CHALLENGE_ID || paused || buildMode || panel !== 'none') return null;
  if (buildChallengeState.active) {
    const remainingMs = Math.max(0, buildChallengeState.deadline - gameClock.now());
    const frac = remainingMs / BUILD_CHALLENGE_TIME_MS;
    // no button while the countdown runs — plain HUD chrome, no `.clickable`
    // needed (and deliberately not added, so it can't eat clicks meant for
    // the world while a challenge is in progress)
    return (
      <div style={{ position: 'absolute', top: '16%', left: '50%', transform: 'translate(-50%,0)', textAlign: 'center', zIndex: 11 }}>
        <div className="rank-badge compact">
          <span style={{ fontSize: 14 }}>
            🔔 {Math.ceil(remainingMs / 1000)}s — {buildChallengeState.built}/{BUILD_CHALLENGE_TARGET} raised
          </span>
        </div>
        <div style={{ width: 200, height: 8, margin: '6px auto 0', borderRadius: 4, background: 'rgba(0,0,0,0.55)', border: '1px solid var(--chrome-2)', overflow: 'hidden' }}>
          <div style={{ width: `${Math.round(frac * 100)}%`, height: '100%', background: 'linear-gradient(90deg,#c98a2c,#e8c141)' }} />
        </div>
      </div>
    );
  }

  // G-12a · the start button moved to the ground's Trials entry (TrialsEntry.tsx)
  return null;
}
