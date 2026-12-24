'use client';
// Wave 43 (B6) — the live readout for whichever of the 3 new challenge
// mechanics (game/challengeModes.ts) applies to the ground the player is
// currently standing on (G-12a · their start buttons are the ground's Trials
// entry's now: TrialsEntry.tsx, game/trials.ts). One component, branching
// internally, rather than three near-identical files — copies
// BuildChallengePanel.tsx's exact shape (gated on destination + not
// paused/buildMode/panel-open, a leaf-module run-state polled on a rAF
// throttle, live countdown) for each branch.
import { useState, type CSSProperties } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import {
  isGatherChallenge, isDefendChallenge, isJoustChallenge,
  gatherChallengeState, GATHER_TARGET_COUNT, GATHER_TIME_MS,
  defendChallengeState, DEFEND_START_HP,
  joustChallengeState, JOUST_RING_COUNT, JOUST_TIME_MS,
} from '@/game/challengeModes';
import { useRafPoll } from './useRafPoll';
import { gameClock } from '@/game/clock';

const BADGE: CSSProperties = { position: 'absolute', top: '16%', left: '50%', transform: 'translate(-50%,0)', textAlign: 'center', zIndex: 11 };
const BAR_WRAP: CSSProperties = { width: 200, height: 8, margin: '6px auto 0', borderRadius: 4, background: 'rgba(0,0,0,0.55)', border: '1px solid var(--chrome-2)', overflow: 'hidden' };

function Bar({ frac, color }: { frac: number; color: string }) {
  return (
    <div style={BAR_WRAP}>
      <div style={{ width: `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`, height: '100%', background: color }} />
    </div>
  );
}

export default function ChallengePanels() {
  const destination = useGameStore((s) => s.destination);
  const paused = useGameStore((s) => s.paused);
  const buildMode = useGameStore((s) => s.buildMode);
  const panel = useGameStore((s) => s.panel);
  // all three states below are plain leaf modules (game/challengeModes.ts),
  // not store/React state — poll on a rAF throttle, same convention
  // BuildChallengePanel/ArenaHud already use for their own non-reactive reads.
  const [, setTick] = useState(0);
  useRafPoll(100, () => setTick((n) => n + 1));

  if (!destination || paused || buildMode || panel !== 'none') return null;

  if (isGatherChallenge(destination)) {
    const g = gatherChallengeState;
    if (g.active) {
      const remainingMs = Math.max(0, g.deadline - gameClock.now());
      const collected = g.points.filter((p) => p.collected).length;
      return (
        <div style={BADGE}>
          <div className="rank-badge compact">
            <span style={{ fontSize: 14 }}>🌿 {Math.ceil(remainingMs / 1000)}s — {collected}/{GATHER_TARGET_COUNT} gathered</span>
          </div>
          <Bar frac={remainingMs / GATHER_TIME_MS} color="linear-gradient(90deg,#2c8ac9,#41c1e8)" />
        </div>
      );
    }
    return null; // G-12a · its start button is the ground's Trials entry's (TrialsEntry.tsx)
  }

  if (isDefendChallenge(destination)) {
    const d = defendChallengeState;
    if (d.active) {
      const remainingMs = Math.max(0, d.deadline - gameClock.now());
      return (
        <div style={BADGE}>
          <div className="rank-badge compact">
            <span style={{ fontSize: 14 }}>🛡️ {Math.ceil(remainingMs / 1000)}s — banner holding</span>
          </div>
          <Bar frac={d.plotHp / DEFEND_START_HP} color="linear-gradient(90deg,#8a2c2c,#e85f5f)" />
        </div>
      );
    }
    return null; // G-12a · its start button is the ground's Trials entry's (TrialsEntry.tsx)
  }

  if (isJoustChallenge(destination)) {
    const j = joustChallengeState;
    if (j.active) {
      const remainingMs = Math.max(0, j.deadline - gameClock.now());
      const avgPrecision = j.hits > 0 ? Math.round((j.precisionSum / Math.max(1, j.ringIndex)) * 100) : 0;
      return (
        <div style={BADGE}>
          <div className="rank-badge compact">
            <span style={{ fontSize: 14 }}>🏇 {Math.ceil(remainingMs / 1000)}s — ring {Math.min(j.ringIndex + 1, JOUST_RING_COUNT)}/{JOUST_RING_COUNT} ({avgPrecision}% precision)</span>
          </div>
          <Bar frac={j.ringIndex / JOUST_RING_COUNT} color="linear-gradient(90deg,#c98a2c,#e8c141)" />
        </div>
      );
    }
    return null; // G-12a · its start button is the ground's Trials entry's (TrialsEntry.tsx)
  }

  return null;
}
