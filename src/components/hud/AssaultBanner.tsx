'use client';
// G-16a · the storming of a band's camp, on screen: whose camp, the phase's task and how far on it is
// (game/hideoutAssault.ts's assaultWords). G-16b · and before it the siege of its stronghold (game/strongholdSiege.ts's
// siegeWords). On RaidBanner's layer and in its dress (GameScreen.tsx), and never beside it:
// that one is at home only, this at the band's destination only. Polled at a 250 ms throttle, as it is.
import { useState } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { assaultWords } from '@/game/hideoutAssault';
import { siegeWords } from '@/game/strongholdSiege';
import { useRafPoll } from './useRafPoll';

export default function AssaultBanner() {
  const destination = useGameStore((s) => s.destination);
  const photoMode = useGameStore((s) => s.photoMode);
  const [, setTick] = useState(0);
  useRafPoll(250, () => setTick((n) => n + 1));

  // G-16b · a stronghold's siege, until its storm begins
  const words = photoMode ? null : siegeWords(destination) ?? assaultWords(destination);
  if (!words) return null;
  return (
    <div className="kk-raid-banner kk-glass" role="status">
      <div className="r-kicker">{words.kicker}</div>
      <div className="r-title">{words.title}</div>
      <div className="r-sub">{words.sub}</div>
    </div>
  );
}
