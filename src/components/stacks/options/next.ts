// The next key, or the next button of the pad, that somebody presses: what an action is to be done with from then on. Each
// hands it over once it comes, or null for Escape, which leaves everything as it was, and gives back how to stop waiting.
import { RESERVED_GAMEPAD_BUTTONS } from '@/game/data/gamepadInput';

export type Next<T> = (take: (it: T | null) => void) => () => void;

export const nextKey: Next<string> = (take) => {
  const onKey = (e: KeyboardEvent) => {
    e.preventDefault();
    if (e.repeat) return; // (still held down since it pressed the button that brought us here)
    // (Firefox would press that button again as a Space comes up)
    window.addEventListener('keyup', (up) => up.preventDefault(), { once: true });
    take(e.code === 'Escape' ? null : e.code);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
};

/** A pad says nothing by itself: it is looked at again and again, the one the game goes by (the first). */
export const nextButton: Next<number> = (take) => {
  let look = requestAnimationFrame(function again() {
    const buttons = navigator.getGamepads?.()[0]?.buttons ?? [];
    const pressed = buttons.findIndex((button, i) => button.pressed && !RESERVED_GAMEPAD_BUTTONS.has(i));
    if (pressed >= 0) take(pressed);
    else look = requestAnimationFrame(again);
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') take(null);
  };
  window.addEventListener('keydown', onKey);
  return () => {
    cancelAnimationFrame(look);
    window.removeEventListener('keydown', onKey);
  };
};
