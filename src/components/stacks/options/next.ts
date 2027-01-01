// The next key, or the next button of the pad, that somebody presses: what an action is to be done with from then on. Each
// hands it over once it comes, or null for Escape, which leaves everything as it was, and gives back how to stop waiting.
import { padButtonsDown } from '@/components/fps/input/padInHand';
import { RESERVED_GAMEPAD_BUTTONS } from '@/game/data/gamepadInput';

export type Next<T> = (take: (it: T | null) => void) => () => void;

/** Hands over the next button of the pad that goes down, whichever it is: not one that is still held since it brought us here. A pad says
 *  nothing by itself: it is looked at again and again. */
function watchPad(take: (button: number) => void): () => void {
  let before = padButtonsDown();
  let look = requestAnimationFrame(function again() {
    const now = padButtonsDown(), pressed = [...now].find((button) => !before.has(button) && !RESERVED_GAMEPAD_BUTTONS.has(button));
    before = now;
    if (pressed !== undefined) take(pressed);
    else look = requestAnimationFrame(again);
  });
  return () => cancelAnimationFrame(look);
}

/** (any button of the pad leaves it as it was too: whoever came here by one may have no Escape at hand) */
export const nextKey: Next<string> = (take) => {
  const onKey = (e: KeyboardEvent) => {
    e.preventDefault();
    if (e.repeat) return; // (still held down since it pressed the button that brought us here)
    // (Firefox would press that button again as a Space comes up)
    window.addEventListener('keyup', (up) => up.preventDefault(), { once: true });
    take(e.code === 'Escape' ? null : e.code);
  };
  window.addEventListener('keydown', onKey);
  const leave = watchPad(() => take(null));
  return () => {
    leave();
    window.removeEventListener('keydown', onKey);
  };
};

export const nextButton: Next<number> = (take) => {
  const leave = watchPad(take);
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape') take(null);
  };
  window.addEventListener('keydown', onKey);
  return () => {
    leave();
    window.removeEventListener('keydown', onKey);
  };
};
