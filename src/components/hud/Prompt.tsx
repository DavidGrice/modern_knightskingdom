'use client';
// What the player can do with what is before them, just beside where they look: the key, and what comes of it. A key that has to
// be held has a ring round it that closes meanwhile. What can be done all the while (get off the horse, leave the room) is
// told smaller, out of the middle of the view: `aside`.
//
// A finger presses the words themselves, for what the large button of its layout is not for (fps/fingers/main.ts): all that
// is told aside, and everything for whoever goes by tapping, who has no button at all.
import { useEffect } from 'react';
import { Hold, cls } from '@/components/ui/kit';
import { useControlNames } from '@/components/ui/useControlNames';
import { gameClock } from '@/game/clock';
import { biteWindowMs, fishingState } from '@/game/fishing';
import type { Prompt as Told } from '@/game/store/slices/uiSlice';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { hold, letGo } from '@/game/touchInput';
import { useDevice } from '@/components/ui/useControlNames';
import { clamp01 } from '@/lib/math';
import { useReading } from './useReading';

/** how much is left of the moment in which a fish that has bitten can be drawn out, or null */
const bite = () => (fishingState.phase === 'biting' ? clamp01((fishingState.biteDeadline - gameClock.now()) / biteWindowMs()) : null);

function Words({ told: { words, key, held }, bare = false }: { told: Told; bare?: boolean }) {
  const done = useGameStore((s) => s.actionProgress) ?? 0, left = useReading(bite, 40), named = useControlNames();
  return (
    <>
      {key && held && !bare && left === null && <small>Hold</small>}
      {key && (held ? <Hold share={left ?? done}>{key}</Hold> : <kbd className="ui-key">{key}</kbd>)}
      <span>{named(words)}</span>
    </>
  );
}

/** `cap`: whether the key or the button that does it as well is named: there is one for whoever has a mouse or a gamepad beside
 *  the screen, and for two thumbs */
function Pressed({ told, cap }: { told: Told; cap: boolean }) {
  // (what was to be done is done, and the words are gone from under the finger)
  useEffect(() => () => letGo('prompt'), []);
  const up = () => letGo('prompt');
  return (
    <button
      type="button" className={cls('ui-chip', told.aside && 'small')}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); hold('prompt'); }} onPointerUp={up} onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Words told={cap ? told : { ...told, key: told.held ? 'Hold' : null }} bare={!cap} />
    </button>
  );
}

/** `touch`: they play with their fingers */
export default function Prompt({ aside = false, touch = false }: { aside?: boolean; touch?: boolean }) {
  const told = useGameStore((s) => s.prompt), layout = useAppStore((s) => s.settings.touchLayout), device = useDevice();
  if (!told || told.aside !== aside) return null;
  if (touch && told.key && (aside || layout === 'tap')) return <Pressed told={told} cap={device !== 'touch' || layout === 'two'} />;
  return <p className={cls('ui-chip', aside && 'small')}><Words told={told} /></p>;
}
