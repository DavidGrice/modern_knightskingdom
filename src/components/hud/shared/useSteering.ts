'use client';
// What the keyboard and a gamepad do to something flat that goes on past its edges (useGrasp.ts has what a hand does): the arrows, the
// keys one walks with and the left stick move over it as long as they are held; plus and minus, and the right stick pushed away or
// drawn near, are a step nearer or farther.
import { useEffect, useRef } from 'react';
import { padInHand } from '@/components/fps/input/padInHand';
import { useHeldKeys } from '@/components/fps/input/useHeldKeys';
import { isTyping } from '@/game/hotkeys';
import { useAppStore } from '@/game/store/appStore';
import type { Hands } from './useGrasp';
import { useRafPoll } from '../useRafPoll';

/** so far one moves over it in a second (pixels), and never for a longer moment than this at once (seconds) */
const PACE = 900, MOMENT = 0.05;
/** a stick rests within this share of its way, and steps past that one, again after so many milliseconds while it is held there */
const RESTS = 0.25, STEPS = 0.6, AGAIN = 260;

export function useSteering({ drag, step }: { drag: Hands['drag']; step: (by: 1 | -1) => void }): void {
  const keys = useHeldKeys(), last = useRef(0), next = useRef(0), latest = useRef(step);
  latest.current = step;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || isTyping(e)) return; // (with those the browser makes its page larger)
      // (by the sign and not by where its key is, which is another place on many a keyboard; and plus without Shift, too)
      if (e.key === '+' || e.key === '=') latest.current(1);
      else if (e.key === '-') latest.current(-1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
  useRafPoll(0, () => {
    const now = performance.now(), moment = Math.min((now - last.current) / 1000, MOMENT), { keybinds } = useAppStore.getState().settings;
    last.current = now;
    const held = (...codes: string[]): number => Number(codes.some((code) => keys.current[code])), stick = (by = 0): number => (Math.abs(by) > RESTS ? by : 0);
    const [lx, ly, , ry = 0] = padInHand()?.axes ?? [];
    const right = held('ArrowRight', keybinds.moveRight) - held('ArrowLeft', keybinds.moveLeft) + stick(lx);
    const down = held('ArrowDown', keybinds.moveBack) - held('ArrowUp', keybinds.moveForward) + stick(ly);
    const by = (PACE * moment) / Math.max(1, Math.hypot(right, down)); // (no faster when it goes both ways)
    if (right || down) drag({ left: -right * by, top: -down * by });
    if (Math.abs(ry) < STEPS) next.current = 0;
    else if (now >= next.current) {
      latest.current(ry < 0 ? 1 : -1);
      next.current = now + AGAIN;
    }
  });
}
