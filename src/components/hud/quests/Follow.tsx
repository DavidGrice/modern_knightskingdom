'use client';
import { Button } from '@/components/ui/kit';
import { useGameStore } from '@/game/store/gameStore';

/** Whether the card on the screen is about this one: a choice only while there are two in hand, a quest and an errand. */
export default function Follow({ which }: { which: 'main' | 'side' }) {
  const both = useGameStore((s) => !!s.sideQuest), follows = useGameStore((s) => s.trackedQuest === which), { setTrackedQuest } = useGameStore.getState();
  if (!both) return null;
  return <Button mark={follows ? 'check' : 'pin'} aria-pressed={follows} onClick={() => setTrackedQuest(which)}>{follows ? 'You follow this one' : 'Follow this one'}</Button>;
}
