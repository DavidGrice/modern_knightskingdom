// What the buttons of a pad do, by their number in the browsers' standard layout. Everybody who reads a button goes by this
// table with the player's own changes to it (settings.gamepadButtons, which the options set: stacks/options/KeysPage.tsx):
// CombatController (attack, block, swap, dodge), GamepadMenuController (windows) and the walk's own look at the pad
// (pollGamepad: components/fps/input/pads.ts: jump, interact, sprint).
//
// The sticks and the d-pad (12 to 15) are not in it and stay as they are: walking is one control for four ways, which makes no
// sense one way at a time, and nothing else may take a part of it away (RESERVED_GAMEPAD_BUTTONS).
export type GamepadAction =
  | 'attack' | 'block' | 'swapWeapon' | 'dodge'
  | 'pause' | 'cancel' | 'menuInventory' | 'menuCrafting' | 'menuQuests'
  | 'jump' | 'interact' | 'accept' | 'sprint' | 'confirm';

export const DEFAULT_GAMEPAD_BUTTONS: Record<GamepadAction, number> = {
  attack: 7, // RT: held to draw a bow, tapped to shoot a crossbow or to strike
  block: 6, // LT: aims with a bow or crossbow, else raises the shield
  swapWeapon: 3, // Y
  dodge: 11, // R-Stick Click

  pause: 9, // Start: closes what is open, leaves the build view, or pauses, as Escape does
  cancel: 1, // B
  menuInventory: 4, // LB
  menuCrafting: 8, // Back
  menuQuests: 10, // L-Stick Click
  confirm: 0, // A: presses what the pad stands on in a window

  jump: 0, // A as well: nobody jumps while a window is open, and `confirm` is only read then
  interact: 2, // X
  accept: 1, // B as well: out in the world there is no window to close
  sprint: 5, // RB
} as const;

/** the d-pad, which walks and nothing else */
export const RESERVED_GAMEPAD_BUTTONS = new Set([12, 13, 14, 15]);

/** as the options list them, like KEYBIND_GROUPS (keybinds.ts) */
export const GAMEPAD_ACTION_GROUPS: { label: string; actions: { id: GamepadAction; label: string }[] }[] = [
  {
    label: 'Movement',
    actions: [
      { id: 'jump', label: 'Jump' },
      { id: 'interact', label: 'Interact, hold to gather' },
      { id: 'accept', label: 'Accept an offer (hold it down)' },
      { id: 'sprint', label: 'Sprint' },
    ],
  },
  {
    label: 'Combat',
    actions: [
      { id: 'attack', label: 'Attack, draw a bow' },
      { id: 'block', label: 'Block, aim' },
      { id: 'swapWeapon', label: 'Swap weapon' },
      { id: 'dodge', label: 'Dodge roll' },
    ],
  },
  {
    label: 'Menus',
    actions: [
      { id: 'pause', label: 'Pause, go back' },
      { id: 'cancel', label: 'Close a window' },
      { id: 'confirm', label: 'Confirm in a window' },
      { id: 'menuInventory', label: 'Satchel and gear' },
      { id: 'menuCrafting', label: 'Crafting' },
      { id: 'menuQuests', label: 'Quest log' },
    ],
  },
];

/** what is written on each button of the standard layout, or where it is */
const BUTTON_LABELS: Record<number, string> = {
  0: 'A', 1: 'B', 2: 'X', 3: 'Y',
  4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT',
  8: 'Back', 9: 'Start',
  10: 'L-Stick Click', 11: 'R-Stick Click',
  12: 'D-Pad Up', 13: 'D-Pad Down', 14: 'D-Pad Left', 15: 'D-Pad Right',
  16: 'Guide',
};
export function gamepadButtonLabel(index: number): string {
  return BUTTON_LABELS[index] ?? `Button ${index}`;
}
