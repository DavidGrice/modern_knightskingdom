'use client';
// The day and the time of day, as it was before the interface had its styles: it stands with the old compass and the old map until
// the three become one instrument.
import { clockLabel, nightFactor } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import KkIcon from '../ui/KkIcon';

export default function WorldClock() {
  const time = useGameStore((s) => s.timeOfDay), day = useGameStore((s) => s.dayCount);
  const now = Math.min(4, Math.floor(time * 5)); // five pips across the day
  return (
    <div className="kk-clock kk-glass">
      <KkIcon name={nightFactor(time) > 0.5 ? 'k-moon' : 'k-sun'} size={13} />
      Day {day + 1} · {clockLabel(time)}
      <span className="pips">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={i === now ? 'on' : ''} />)}</span>
    </div>
  );
}
