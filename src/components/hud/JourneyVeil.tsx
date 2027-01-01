'use client';
// The dark that a journey goes through (game/travel/journey.ts): over the picture of the world, and under all that is written on it.
import { useRef } from 'react';
import { veil } from '@/game/travel/journey';
import { useRafPoll } from './useRafPoll';

export default function JourneyVeil() {
  const own = useRef<HTMLDivElement>(null), was = useRef(0);
  useRafPoll(0, () => {
    const now = veil();
    if (now === was.current || !own.current) return;
    was.current = now;
    own.current.style.opacity = String(now);
    own.current.hidden = now === 0;
  });
  return <div ref={own} hidden aria-hidden="true" style={{ position: 'absolute', inset: 0, background: '#000', opacity: 0, pointerEvents: 'none' }} />;
}
