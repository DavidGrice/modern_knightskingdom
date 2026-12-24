'use client';
// G-12a · while Richard's challenge runs at the ground the player stands on: its name and the step's objective
// (game/campaign.ts's campaignObjective) — what to do next, where a cut interface line left the story a gap. Drawn
// where the minigames' countdowns are (top centre); a Trial under way holds the challenge and takes the spot. Its
// words are the script's (data/campaign.ts), reactive on the saved progress; a Trial's run is a leaf module's, polled
// as the minigames' own panels poll it.
import { useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { campaignObjective } from '@/game/campaign';
import { trialRunning } from '@/game/trials';
import { useControlNames } from '../ui/useControlNames';
import { useRafPoll } from './useRafPoll';

export default function CampaignObjective() {
  const destination = useGameStore((s) => s.destination);
  const campaign = useGameStore((s) => s.campaign);
  const buildings = useGameStore((s) => s.buildings);
  const paused = useGameStore((s) => s.paused);
  const buildMode = useGameStore((s) => s.buildMode);
  const panel = useGameStore((s) => s.panel);
  const named = useControlNames();
  const [, setTick] = useState(0);
  useRafPoll(250, () => setTick((n) => n + 1));
  const shown = campaignObjective(destination, campaign, buildings);
  if (!shown || trialRunning(destination!) || paused || buildMode || (panel !== 'none' && panel !== 'dialogue')) return null;
  return (
    <div className="kk-campaign-objective" style={{ position: 'absolute', top: '16%', left: '50%', transform: 'translate(-50%,0)', textAlign: 'center', zIndex: 11 }}>
      <div className="rank-badge compact">
        <span style={{ fontSize: 14 }}>📜 {shown.name} · {named(shown.objective)}</span>
      </div>
    </div>
  );
}
