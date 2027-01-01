'use client';
// The controller at the front door (door/FrontDoor.tsx): the login, the menu, the options, the making of a knight and every other screen
// that is not the game itself. The d-pad and `confirm` go along what can be pressed there, and B or Start goes back, as Escape does.
// In the game it is GamepadMenuController.tsx.
import { isRebindListening } from '@/game/data/keybinds';
import { useAppStore } from '@/game/store/appStore';
import { leaveScreen } from '../stacks/useStackEscape';
import { padButtonsDown } from './input/padInHand';
import { goAlong, padPresses, usePads } from './padPresses';

/** it begins at what the screen is for, if that has a button: to play on, or the next page (and at the no of a question) */
const begin = (items: HTMLElement[]): HTMLElement => (items[0].closest('dialog') ? undefined : items.find((it) => it.matches('.main'))) ?? items[0];

/** The pad's buttons at the front door, read once per call. `held`: those that are down as one comes there. */
export function doorPads(held?: ReadonlySet<number>): () => void {
  const pads = padPresses(held), along = goAlong();
  return () => {
    const presses = pads(), { pause, cancel } = useAppStore.getState().settings.gamepadButtons;
    if (isRebindListening()) return; // (what is pressed now is wanted elsewhere: options/next.ts)
    const card = document.querySelector('dialog[open]');
    if (presses.edge(cancel) || presses.edge(pause)) {
      if (card) card.querySelector<HTMLElement>('button')!.click(); // (its first button always is the no)
      else leaveScreen();
      return;
    }
    const open = () => card ?? document.querySelector('.door');
    along(presses, open, { begin, page: () => (card ? null : document.querySelector('.door .ui-page')) });
  };
}

export default function DoorPads() {
  usePads(() => doorPads(padButtonsDown()));
  return null;
}
