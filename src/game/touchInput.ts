'use client';
// What the player's fingers hold and ask for: the bridge between the controls on the screen (components/hud/TouchControls.tsx,
// which stand in the page) and the player in the world (components/fps/, inside the Canvas). Neither of the two imports the
// other: the fingers write here (touch/fingers.ts), and once in every frame it is read there, as a gamepad is
// (components/fps/input/pads.ts), after which fingers/guide.ts makes of it what the player does.
import { exposeDebug } from '@/lib/debugHooks';

/** what a button does, for as long as it is held */
export type Held = 'main' | 'guard' | 'attack' | 'interact' | 'block' | 'jump' | 'prompt';

interface Spot { x: number; z: number }
interface Place extends Spot { y: number }

/** what somebody has tapped in the world: a foe, somebody to talk to, a thing to be used, or a spot to go to */
export interface Tapped {
  /** the spot that is looked at, and gone by as they move */
  at: Place;
  /** where one stands for it */
  to: Spot;
  /** the foe (his id) */
  foe?: number;
  /** what one will be offered there, once one is near enough: its id and its kind (interaction/types.ts) */
  what?: { id: string; kind: string };
  /** whoever it is, by the key they are looked at under (targeting.ts): they walk about */
  who?: string;
}

/** all that is at rest */
const atRest = () => ({
  /** the stick, 0 to 1 from its middle to its edge, to the right and towards the player */
  moveX: 0, moveY: 0,
  /** it is pushed over its edge: they run */
  sprint: false,
  /** how far a finger has gone since the last frame to look round (pixels) */
  lookDX: 0, lookDY: 0,
  /** seconds since a finger has last turned the view: no help is to turn it against one */
  rested: 10,
  main: false, guard: false, attack: false, interact: false, block: false, jump: false,
  /** `attack` is for a foe, whatever else is before them: they strike, and do not work at the tree beside him */
  strikes: false,
  /** the words that say what can be done are pressed themselves (hud/Prompt.tsx) */
  prompt: false,
  /** a roll is asked for, and not yet begun */
  roll: false,
  /** buttons a finger has left: they are let go once a frame has seen them held (letGoOf) */
  lifted: [] as Held[], leaving: [] as Held[],
  /** where on the screen it has been tapped, for the next frame to see what is there (pixels) */
  tap: null as { x: number; y: number } | null,
  /** One button: whom or what they have chosen by a tap. Tap to go: where they are going, and for what */
  picked: null as Tapped | null,
  /** a gamepad's stick is pushed */
  steered: false,
  /** the way they go by themselves, as the stick would say it */
  led: null as { x: number; y: number } | null,
});

export const touchState = {
  /** the controls are on the screen */
  active: false,
  ...atRest(),
  /** where the chosen one is on the screen (pixels), if it is there: `foe`, with his corners round him */
  mark: { x: 0, y: 0, vis: false, foe: false },
};

/** Lets go of everything. A window, a rest or the view from above takes the controls off the screen, and the fingers still on
 *  them are never told that they have been lifted. */
export function resetTouchState(): void {
  Object.assign(touchState, atRest());
  touchState.mark.vis = false;
}

/** A finger comes down on a button… */
export function hold(what: Held): void {
  touchState[what] = true;
  touchState.lifted = touchState.lifted.filter((one) => one !== what);
  touchState.leaving = touchState.leaving.filter((one) => one !== what);
}
/** …and is lifted from it. (A quick one does both between two frames, and is not to be missed.) */
export function letGo(what: Held): void {
  touchState.lifted.push(what);
}
/** once a frame, before anybody reads what is held: what was lifted before the last one is held no more */
export function letGoOf(): void {
  for (const what of touchState.leaving) touchState[what] = false;
  touchState.leaving = touchState.lifted;
  touchState.lifted = [];
}

/** which way they go by their fingers, or by themselves: how far to the right and towards the player, at most 1 long */
export function touchStride(): { x: number; y: number } | null {
  const { active, moveX, moveY, led } = touchState;
  if (!active) return null;
  return moveX || moveY ? { x: moveX, y: moveY } : led;
}

export function detectTouch(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/** whether a mouse (or another fine pointer) is there to use — a hybrid laptop has one, a phone or tablet does not */
export function detectMouse(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(any-pointer: fine)').matches;
}

/** Whether the on-screen controls show, which goes with what prompts are to name (Options, Controls): Touch puts them
 *  there (on a laptop with a screen to touch, or one the browser does not tell of); Keys and Gamepad take them away where
 *  there is a mouse, which their full-screen look surface would cover, but never on a device that is only touched: it has no
 *  other way to walk or to pause; and Automatic leaves it to detectTouch(). */
export function showTouchControls(
  inputMode: 'auto' | 'keyboard' | 'gamepad' | 'touch', touchCapable: boolean, hasMouse: boolean,
): boolean {
  if (inputMode === 'touch') return true;
  if (inputMode === 'auto') return touchCapable;
  return touchCapable && !hasMouse;
}

exposeDebug('__kktouch', touchState);
