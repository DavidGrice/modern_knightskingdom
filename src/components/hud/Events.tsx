'use client';
// What is cried out to the player at the top of the view (eventWords.ts), one thing at a time, whatever window is open.
import { Banner } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { useGameStore } from '@/game/store/gameStore';
import { counted } from '@/lib/words';
import { eventOf } from './eventWords';
import { useReading } from './useReading';

export default function Events() {
  const cry = useReading(() => eventOf(useGameStore.getState())), named = useControlNames();
  if (!cry) return null;
  const { title, words = '', until, left, share, urgent } = cry;
  // (a screen reader is told when it comes and what it is, and not every second how many are left)
  const time = until !== undefined ? ` in ${counted(until, 'second')}` : left !== undefined && `, ${counted(left, 'second')} left`;
  return <Banner key={title} title={title} share={share} role={urgent ? 'alert' : 'status'}>{named(words)}{time && <span aria-hidden="true">{time}</span>}</Banner>;
}
