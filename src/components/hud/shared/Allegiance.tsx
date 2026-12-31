'use client';
// Where one stands between the two houses: what one's deeds say, which is not always what one has sworn.
import type { CSSProperties } from 'react';
import { ALLEGIANCE_MAX, ALLEGIANCE_MIN, allegianceFrac, allegianceTier, HOUSE_NAME, leaningHouse } from '@/game/data/allegiance';
import { useGameStore } from '@/game/store/gameStore';
import Readable from './Readable';

export default function Allegiance() {
  const value = useGameStore((s) => s.allegiance), sworn = useGameStore((s) => s.alliance);
  const { title, blurb } = allegianceTier(value), leans = leaningHouse(value);
  return (
    <Readable name="Where you stand between the two houses" className="houses">
      <div className="houses-between">
        <span>Cedric</span>
        {/* (a mark on a line, and nothing that fills: to stand in the middle is not half of anything) */}
        <div className="ui-slider" role="meter" aria-label="How far you are from Cedric's side to King Leo's" aria-valuemin={ALLEGIANCE_MIN} aria-valuemax={ALLEGIANCE_MAX} aria-valuenow={value} style={{ '--v': allegianceFrac(value) } as CSSProperties}>
          <div className="run"><div className="track" /><div className="knob" /></div>
        </div>
        <span>King Leo</span>
      </div>
      <p><b>{title}.</b> {blurb}</p>
      <p>{value === 0 ? 'You stand right in the middle.' : `You stand ${Math.abs(value)} of ${ALLEGIANCE_MAX} on the side of ${value > 0 ? HOUSE_NAME.leo : HOUSE_NAME.cedric}.`}</p>
      <p>
        {!sworn ? 'You have sworn to neither of them, and both are still asking.'
          : `You have sworn to ${HOUSE_NAME[sworn]}${leans && leans !== sworn ? ', but what you have done of late says otherwise.' : '.'}`}
      </p>
    </Readable>
  );
}
