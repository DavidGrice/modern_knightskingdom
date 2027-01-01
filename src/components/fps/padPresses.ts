'use client';
// What the two that go through menus by a pad have in common (GamepadMenuController.tsx in the game, DoorPads.tsx at the front door):
// which buttons were pressed just now, and the way along whatever can be pressed.
import { useEffect } from 'react';
import { useAppStore } from '@/game/store/appStore';
import { padInHand } from './input/padInHand';

/** every element the rove/Tab should stop on inside an open panel — mirrors
 *  what a keyboard's own Tab order already reaches natively, so the two
 *  input methods land on exactly the same set. (Of a row of switches, `Seg`, it stops
 *  at each: a keyboard goes along them by its arrows.) */
const FOCUSABLE_SELECTOR = 'button:not(:disabled), input:is([type="radio"], [type="range"]):not(:disabled), [tabindex]:not([tabindex="-1"])';

export const pressable = (root: Element | null): HTMLElement[] => Array.from(root?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);

/** Puts a control at hand, and shows which: a browser rings the one that is reached by a key, and not, once a mouse has been used,
 *  the one that a script goes to. A player with a pad would not see where they are then. */
export const takeUp = (it: HTMLElement | undefined): void => it?.focus({ focusVisible: true } as FocusOptions);

/** One look at the pad: `edge` says whether a button went down since the last, `isDown` whether it is down, `released` whether it came up. */
export interface Presses { edge: (button: number) => boolean; isDown: (button: number) => boolean; released: (button: number) => boolean }

/** hand-rolled edge detector — a Gamepad object has no native down/up
 *  event. A missing pad (never connected, or disconnected mid-session) reads
 *  every button as not-pressed, which self-heals a stuck edge within one
 *  poll exactly like the player's own pollGamepad (input/pads.ts) does for
 *  movement. Every button is read at EVERY poll, whether or not its press
 *  would do anything now: one skipped while paused, and held through it,
 *  would read as a new press afterwards. `held`: those that are down already. */
export function padPresses(held: ReadonlySet<number> = new Set()): () => Presses {
  let now = held;
  return () => {
    const was = now, gp = padInHand();
    now = new Set((gp?.buttons ?? []).flatMap(({ pressed }, i) => (pressed ? [i] : [])));
    const isDown = (button: number) => now.has(button);
    return { isDown, edge: (button) => isDown(button) && !was.has(button), released: (button) => was.has(button) && !isDown(button) };
  };
}

/** A box of words that has more in it than it shows is read to its end before one goes on from it: whether there was more. */
function readOn(box: Element | null, way: number): boolean {
  if (!box) return false;
  const { scrollTop } = box;
  box.scrollTop += way * box.clientHeight * 0.75;
  return box.scrollTop !== scrollTop;
}

/** how long a way is held on a slider before it goes on by itself, and how long each step takes then (ms) */
const HELD = 400, EACH = 70;
/** A slider goes a step to the left or to the right, as by the arrow keys. (React hears only of what the browser itself sets.) */
function slide(it: HTMLInputElement, way: number): void {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!, step = Number(it.step) || 1;
  set.call(it, String(Math.min(Number(it.max), Math.max(Number(it.min), Number(it.value) + way * step))));
  it.dispatchEvent(new Event('input', { bubbles: true }));
}

const UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;

/** The way along what can be pressed in `open()`: the d-pad's up and down go from one to the next, `confirm` presses it, and left and right
 *  move a slider. On a `screen` of its own, `begin` is where it starts if nothing there is at hand, also for whoever presses `confirm`
 *  first, and `page` what is scrolled to its end before one goes round from the last to the first. */
export function goAlong() {
  let slidesAt = 0;
  return ({ edge, isDown }: Presses, open: () => Element | null, screen?: { begin: (items: HTMLElement[]) => HTMLElement; page: () => Element | null }): void => {
    const up = edge(UP), down = edge(DOWN), confirm = edge(useAppStore.getState().settings.gamepadButtons.confirm);
    if (up || down || confirm) {
      const items = pressable(open()), at = items.indexOf(document.activeElement as HTMLElement), way = down ? 1 : -1;
      if (!items.length) return;
      if (at === -1 && (up || down || screen)) takeUp(screen?.begin(items) ?? items[0]);
      else if (up || down) {
        const next = at + way, isRound = next < 0 || next === items.length, box = items[at].matches('[role="group"]') ? items[at] : null;
        if (!readOn(box, way) && !(isRound && readOn(screen?.page() ?? null, way))) takeUp(items[(next + items.length) % items.length]);
      }
      // `confirm` (default A) activates whatever's currently focused — a
      // real DOM `.click()`, so it fires the exact same onClick a mouse
      // click or a keyboard Enter/Space already would, no separate action table.
      if (confirm && (at >= 0 || !screen)) (document.activeElement as HTMLElement | null)?.click();
    }
    const pressed = edge(LEFT) || edge(RIGHT), way = Number(isDown(RIGHT)) - Number(isDown(LEFT)), on = document.activeElement;
    if (way && on instanceof HTMLInputElement && on.type === 'range' && (pressed || performance.now() >= slidesAt)) {
      slidesAt = performance.now() + (pressed ? HELD : EACH);
      slide(on, way);
    }
  };
}

/** Has the pad looked at on every animation frame for as long as the component is there: on the page's own and not the world's (useFrame),
 *  which draws none while the game is paused. */
export function usePads(make: () => () => void): void {
  useEffect(() => {
    const poll = make();
    let raf = requestAnimationFrame(function tick() {
      poll();
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
