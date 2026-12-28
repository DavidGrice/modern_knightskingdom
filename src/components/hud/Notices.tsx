'use client';
// What has just happened, the newest first. There are as many as there is room for: whole ones fall out at the lower end.
import { Notice } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { useGameStore } from '@/game/store/gameStore';

export default function Notices() {
  const notices = useGameStore((s) => s.notifications), named = useControlNames();
  return (
    <div className="hud-notices" role="log" aria-label="What has happened">
      {[...notices].reverse().map(({ id, text, gold, mark }) => <Notice key={id} gold={gold} mark={mark ?? (gold ? 'star' : undefined)}>{named(text)}</Notice>)}
    </div>
  );
}
