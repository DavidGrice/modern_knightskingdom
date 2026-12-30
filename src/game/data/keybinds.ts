// Every key that can be changed, by what is done with it: the usual ones, and the names and groups the options list them by
// (stacks/options/KeysPage.tsx). Escape (go back, or pause) is not among them: it is the same everywhere.

interface KeybindGroup {
  label: string;
  actions: { id: string; label: string }[];
}

export const KEYBIND_GROUPS: KeybindGroup[] = [
  {
    label: 'Movement',
    actions: [
      { id: 'moveForward', label: 'Move forward' },
      { id: 'moveBack', label: 'Move back' },
      { id: 'moveLeft', label: 'Move left' },
      { id: 'moveRight', label: 'Move right' },
      { id: 'sprint', label: 'Sprint' },
      { id: 'jump', label: 'Jump' },
      { id: 'lookLeft', label: 'Look left' },
      { id: 'lookRight', label: 'Look right' },
      { id: 'lookUp', label: 'Look up' },
      { id: 'lookDown', label: 'Look down' },
    ],
  },
  {
    label: 'Actions',
    actions: [
      { id: 'interact', label: 'Interact' },
      { id: 'swapWeapon', label: 'Swap weapon' },
      { id: 'dodge', label: 'Dodge roll' },
      { id: 'sword', label: 'Take the sword' },
      { id: 'halberd', label: 'Take the halberd' },
      { id: 'spear', label: 'Take the spear' },
      { id: 'crossbow', label: 'Take the crossbow' },
      { id: 'longbow', label: 'Take the longbow' },
      { id: 'accept', label: 'Accept an offer (hold it down)' },
      { id: 'mark', label: 'Mark enemies' },
    ],
  },
  {
    label: 'Panels',
    actions: [
      { id: 'inventory', label: 'Satchel and gear' },
      { id: 'craft', label: 'Crafting' },
      { id: 'quests', label: 'Quest log' },
      { id: 'skills', label: 'Abilities' },
      { id: 'build', label: 'Build view' },
      { id: 'camera', label: 'First or third person' },
      { id: 'minimap', label: 'Map: near or far' },
      { id: 'emotes', label: 'Emotes' },
      { id: 'roster', label: 'Homestead roster' },
      { id: 'tactics', label: 'Defender orders' },
      { id: 'lore', label: 'The Chronicle' },
      { id: 'bestiary', label: 'Collection book' },
      { id: 'scan', label: 'Record what you look at' },
      { id: 'photoMode', label: 'Photo mode' },
      { id: 'help', label: 'How to play' },
    ],
  },
];

export const DEFAULT_KEYBINDS: Record<string, string> = {
  moveForward: 'KeyW',
  moveBack: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  lookLeft: 'ArrowLeft',
  lookRight: 'ArrowRight',
  lookUp: 'ArrowUp',
  lookDown: 'ArrowDown',
  interact: 'KeyE',
  swapWeapon: 'KeyQ',
  dodge: 'KeyR', // Wave 40 (A6) · confirmed unbound anywhere in this rebindable system
  inventory: 'KeyI',
  craft: 'KeyC',
  quests: 'KeyJ',
  skills: 'KeyK',
  build: 'KeyB',
  camera: 'KeyV',
  emotes: 'KeyG',
  roster: 'KeyN',
  tactics: 'KeyT',
  lore: 'KeyL',
  // F-10a · was KeyG, emotes' own key: the hotkey switch takes the first action bound to a code, so the Collection
  // Book had no working key. O is free of the build view's hotkeys too (useBuildHotkeys.ts)
  bestiary: 'KeyO',
  scan: 'KeyF',
  photoMode: 'KeyP',
  help: 'KeyH',
  minimap: 'KeyM',
  // (whatever comes new stands last: of two actions on one key the first is obeyed, so that a key the player has long given to
  // something else goes on doing it)
  sword: 'Digit1',
  halberd: 'Digit2',
  spear: 'Digit3',
  crossbow: 'Digit4',
  longbow: 'Digit5',
  accept: 'Enter',
  mark: 'KeyX', // (in the build view the wrecking tool is on it: useBuildHotkeys.ts)
};

/** keys that nothing has while one plays */
const SPARE = ['KeyZ', 'KeyY', 'KeyU'];

/** A stored map merged over the defaults by action, so a save from before an action existed (or before rebinding
 *  shipped at all) still has every key bound. F-10a · a map that still holds the shipped collision — the Collection
 *  Book on the very key the emote wheel has — takes the Collection Book's new default instead, unless that key is
 *  bound to something else by now; a map where either of the two was rebound apart is the player's and is kept. And an
 *  action newer than the map, whose key the player has long given to something else, takes one that is free. */
export function mergeStoredKeybinds(saved: Record<string, string> = {}): Record<string, string> {
  const kb = { ...DEFAULT_KEYBINDS, ...saved };
  const others = (action: string) => Object.keys(kb).filter((other) => other !== action).map((other) => kb[other]);
  for (const action of Object.keys(DEFAULT_KEYBINDS)) {
    if (action in saved || !others(action).includes(kb[action])) continue;
    kb[action] = SPARE.find((code) => !others(action).includes(code)) ?? kb[action];
  }
  if (kb.bestiary === kb.emotes && !Object.values(kb).includes(DEFAULT_KEYBINDS.bestiary)) kb.bestiary = DEFAULT_KEYBINDS.bestiary;
  return kb;
}

/** the labels of the other actions bound to the same code as `action` — what the rebind row warns about, since the
 *  hotkey switch obeys only the first of them (GameScreen.tsx) */
export function keybindConflicts(kb: Record<string, string>, action: string): string[] {
  return KEYBIND_GROUPS.flatMap((g) => g.actions)
    .filter((a) => a.id !== action && kb[a.id] === kb[action])
    .map((a) => a.label);
}

// While the options wait for the next key, for an action to get it, nobody else may take that key for their own: not the
// game's hotkeys, and not the screen, which goes back at Escape. A count and not a flag: whoever begins to wait may do so
// before the one before them has stopped.
let rebindListeners = 0;
/** somebody waits for a key, until they call what they get back; calling that twice counts once */
export function holdRebindListening(): () => void {
  rebindListeners++;
  let held = true;
  return () => {
    if (held) { held = false; rebindListeners--; }
  };
}
export function isRebindListening(): boolean {
  return rebindListeners > 0;
}

/** a short, readable label for a KeyboardEvent.code, for the rebind UI */
export function codeLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow')) return `${code.slice(5)} Arrow`;
  const named: Record<string, string> = {
    Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift',
    ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'R-Alt',
    Tab: 'Tab', CapsLock: 'Caps Lock',
  };
  return named[code] ?? code;
}

/** the four movement keys as one label — 'WASD' while each is one letter, else slash-separated */
export function movementLabel(kb: Record<string, string>): string {
  const keys = [kb.moveForward, kb.moveLeft, kb.moveBack, kb.moveRight].map(codeLabel);
  return keys.every((l) => l.length === 1) ? keys.join('') : keys.join('/');
}
