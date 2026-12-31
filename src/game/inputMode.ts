'use client';
// Wave 15: which input device the player is actually using RIGHT NOW, so the
// HUD can show "E"/"X"/a touch-appropriate label instead of always assuming
// a keyboard. Two deliberately separate things, same split as
// GraphicsQuality vs suggestGraphicsQuality():
//  - Settings.inputMode ('auto'|'keyboard'|'gamepad'|'touch', appStore.ts) —
//    PERSISTED, the player's own manual override. 'auto' by default.
//  - activeInputDevice (gameStore.ts) — NOT persisted, a live "what did the
//    player's hands touch most recently" fact. Only consulted when the
//    setting is 'auto'; updated below from real input events, not from mere
//    device presence (a gamepad sitting connected but untouched, or a touch
//    device whose player is using a paired keyboard, shouldn't flip this).
//
// Written from: the player's keydown listener and pollGamepad
// (components/fps/input/usePlayerInput.ts, pads.ts — real button/axis
// motion) + CombatController's mousedown + TouchControls, as
// a finger comes down. Read by whatever names a control to the player (the prompt,
// the notices, the sheets of controls) via resolveInputDevice().
import { useGameStore } from './store/gameStore';
import { codeLabel } from './data/keybinds';
import { DEFAULT_TOUCH_LAYOUT, touchLabel, type TouchLayout } from './touch/layouts';
import { gamepadButtonLabel, type GamepadAction } from './data/gamepadInput';

export type InputDevice = 'keyboard' | 'touch' | 'gamepad';

// module-local mirror of gameStore's activeInputDevice, purely so callers on
// a hot path (pollGamepad, once a frame) can skip the getState()+set() round
// trip once the device hasn't actually changed, rather than relying on
// setActiveInputDevice's own dedupe alone.
let last: InputDevice = 'keyboard';

/** call from a real input event handler — a keydown, a mousedown, a
 *  touchstart, an actual pressed gamepad button/moved stick. */
export function noteInputDevice(d: InputDevice) {
  if (last === d) return;
  last = d;
  useGameStore.getState().setActiveInputDevice(d);
}

/** Settings.inputMode 'auto' resolves to whichever device last produced a
 *  real input event; any explicit choice always wins over that. */
export function resolveInputDevice(mode: 'auto' | InputDevice, active: InputDevice): InputDevice {
  return mode === 'auto' ? active : mode;
}

/** the two rebind tables a label is read from — Settings (appStore.ts) is one */
export interface Bindings {
  keybinds: Record<string, string>;
  gamepadButtons: Record<string, number>;
  /** how they play with their fingers, if they do */
  touchLayout?: TouchLayout;
}

/** the pad's own buttons for the keyboard's actions that have one */
const ON_PAD: Partial<Record<string, GamepadAction>> = {
  interact: 'interact', accept: 'accept', jump: 'jump', sprint: 'sprint', dodge: 'dodge', swapWeapon: 'swapWeapon',
  inventory: 'menuInventory', craft: 'menuCrafting', quests: 'menuQuests',
};

/** what is done with a mouse button, which no key can be given to */
const BUTTONS: ReadonlySet<string> = new Set(['attack', 'block']);

/** What the player presses for an action of keybinds.ts (or to attack, or to block), on what they are playing with. F-10a · keyboard and gamepad
 *  name the player's own binding (both can be changed: Options, Keys); on a touch screen it is the word on the button
 *  (touch/layouts.ts). What a pad or a touch screen has no control for is named by its key. */
export function controlLabel(action: string, device: InputDevice, b: Bindings): string {
  const word = device === 'touch' ? touchLabel(action, b.touchLayout ?? DEFAULT_TOUCH_LAYOUT) : null;
  if (word) return word;
  if (action === 'attack') return attackLabel(device, b);
  if (action === 'block') return blockLabel(device, b);
  const button = device === 'gamepad' ? ON_PAD[action] : undefined;
  return button ? gamepadButtonLabel(b.gamepadButtons[button]) : codeLabel(b.keybinds[action] ?? '');
}

export const interactLabel = (device: InputDevice, b: Bindings): string => controlLabel('interact', device, b);

/** Words that name an action in braces — "assign one in the Roster ({roster})" — with what the player presses for it
 *  in its place. Notices, objectives and lines are written so, and filled in where they are shown (useControlNames),
 *  so that none of them names a key the player has moved. */
export function nameControls(text: string, device: InputDevice, b: Bindings): string {
  return text.replace(/\{(\w+)\}/g, (all, action: string) => (action in b.keybinds || BUTTONS.has(action) ? controlLabel(action, device, b) : all));
}

// the hold-to-gather/build prompt: on keyboard/mouse this is a held LMB
// ("Click" — combat.ts's CLICK_HELD_TARGET_KINDS), but gamepad/touch were
// never given a separate hold-input for it (game/interaction/holdToAct.ts's
// `heldInput` — search that name for why) — they still gather by holding
// their ordinary Interact button, so the prompt has to say THAT, not
// "Click", or it would point at a control that does nothing here.
export function clickHoldLabel(device: InputDevice, b: Bindings): string {
  return device === 'keyboard' ? 'Click' : interactLabel(device, b);
}

// F-10a · attack/draw and block/aim: the mouse buttons on keyboard/mouse (not
// rebindable), or the player's pad buttons
function attackLabel(device: InputDevice, b: Bindings): string {
  if (device === 'gamepad') return gamepadButtonLabel(b.gamepadButtons.attack);
  return 'LMB';
}
function blockLabel(device: InputDevice, b: Bindings): string {
  if (device === 'gamepad') return gamepadButtonLabel(b.gamepadButtons.block);
  return 'RMB';
}
