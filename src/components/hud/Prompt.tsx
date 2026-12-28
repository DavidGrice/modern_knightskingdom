'use client';
// What the player can do with what is before them, just beside where they look: the key, and what comes of it. A key that has to
// be held has a ring round it that closes meanwhile. What can be done all the while (get off the horse, leave the room) is
// told smaller, out of the middle of the view: `aside`.
import { Hold, cls } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { gameClock } from '@/game/clock';
import { biteWindowMs, fishingState } from '@/game/fishing';
import type { Prompt as Told } from '@/game/store/slices/uiSlice';
import { useGameStore } from '@/game/store/gameStore';
import { clamp01 } from '@/lib/math';
import { useReading } from './useReading';

/** how much is left of the moment in which a fish that has bitten can be drawn out, or null */
const bite = () => (fishingState.phase === 'biting' ? clamp01((fishingState.biteDeadline - gameClock.now()) / biteWindowMs()) : null);

function Words({ told: { words, key, held } }: { told: Told }) {
  const done = useGameStore((s) => s.actionProgress) ?? 0, left = useReading(bite, 40), named = useControlNames();
  return (
    <>
      {key && held && left === null && <small>Hold</small>}
      {key && (held ? <Hold share={left ?? done}>{key}</Hold> : <kbd className="ui-key">{key}</kbd>)}
      <span>{named(words)}</span>
    </>
  );
}

export default function Prompt({ aside = false }: { aside?: boolean }) {
  const told = useGameStore((s) => s.prompt);
  return told && told.aside === aside ? <p className={cls('ui-chip', aside && 'small')}><Words told={told} /></p> : null;
}
