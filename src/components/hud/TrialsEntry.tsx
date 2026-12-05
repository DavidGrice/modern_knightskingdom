'use client';
// G-12a · the 'Trials' entry at every challenge ground: the ground's minigame (game/trials.ts), replayable as before
// but no longer the ground's first offer — Richard's voiced challenge is (OD-03 A). One button where each minigame's
// own start button used to sit, gated exactly as those were (the ground claimed — ClaimBanner.tsx owns this spot until
// it is — no run under way, nothing paused, building or open over it); it opens to that start button. The running
// minigame's countdown stays its own panel's (BuildChallengePanel.tsx, ChallengePanels.tsx).
import { useState, type CSSProperties } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { TRIALS, startTrial, trialOf, trialRunning } from '@/game/trials';
import { useRafPoll } from './useRafPoll';

const START_WRAP: CSSProperties = { position: 'absolute', bottom: 92, left: '50%', transform: 'translateX(-50%)', zIndex: 11, textAlign: 'center' };

export default function TrialsEntry() {
  const destination = useGameStore((s) => s.destination);
  const claimed = useGameStore((s) => (destination ? !!s.claimedWorlds[destination] : false));
  const paused = useGameStore((s) => s.paused);
  const buildMode = useGameStore((s) => s.buildMode);
  const panel = useGameStore((s) => s.panel);
  const notify = useGameStore((s) => s.notify);
  const [open, setOpen] = useState(false);
  // a run's state is a plain leaf module — polled, as the minigames' own panels do
  const [, setTick] = useState(0);
  useRafPoll(100, () => setTick((n) => n + 1));

  const kind = trialOf(destination);
  if (!destination || !kind || !claimed || paused || buildMode || panel !== 'none' || trialRunning(destination)) return null;

  return (
    <div className="clickable" style={START_WRAP}>
      {open ? (
        <>
          <button
            className="menu-btn banner"
            onClick={() => {
              setOpen(false);
              const toast = startTrial(destination);
              if (toast) notify(toast, true);
            }}
          >
            {TRIALS[kind].label}
          </button>
          <button className="menu-btn" onClick={() => setOpen(false)} style={{ marginLeft: 8 }}>✕</button>
        </>
      ) : (
        <button className="menu-btn banner" onClick={() => setOpen(true)}>🏆 Trials</button>
      )}
    </div>
  );
}
