'use client';
// Where one stands between the two houses: what one's deeds say, which is not always what one has sworn.
import { Bar } from '@/components/ui/kit';
import { allegianceFrac, allegianceTier, HOUSE_NAME, leaningHouse } from '@/game/data/allegiance';
import { useGameStore } from '@/game/store/gameStore';

export default function Allegiance() {
  const value = useGameStore((s) => s.allegiance), sworn = useGameStore((s) => s.alliance);
  const { title, blurb } = allegianceTier(value), leans = leaningHouse(value);
  return (
    <div className="houses">
      <div className="houses-between">
        <span>Cedric</span>
        <Bar of="renown" value={allegianceFrac(value)} thin label="How far you are from Cedric's side to King Leo's" />
        <span>King Leo</span>
      </div>
      <p><b>{title}.</b> {blurb}</p>
      <p>
        {!sworn ? 'You have sworn to neither of them, and both are still asking.'
          : `You have sworn to ${HOUSE_NAME[sworn]}${leans && leans !== sworn ? ', but what you have done of late says otherwise.' : '.'}`}
      </p>
    </div>
  );
}
