// What the player's keys do. One row per action of data/keybinds.ts that a single press carries out; what is held
// (walking, sprinting, the interact key, the arrow keys' look) is read where the player moves (components/fps/input/).
// A new key is a row here and one in keybinds.ts.
//
// Every listener for a key asks `pressed` or `actionOf` whose key it was, so that a letter typed into a search box, a
// key held down and a key being bound in Options are nobody's order, wherever they are listened for.
import { cycleWeapon, readyWeapon } from './combat';
import { closeWheel, commandWheel, openWheel } from './commandWheel';
import { DEFENDER_ORDER_COUNT, giveDefenderOrder } from './data/defenderOrders';
import { isRebindListening } from './data/keybinds';
import { WEAPON_SLOTS } from './data/weapons';
import { afoot, awake, inPlay } from './inPlay';
import { askToMark } from './marking';
import { holdOffer, letOfferGo } from './offers';
import { useAppStore } from './store/appStore';
import { useGameStore, type GameState, type PanelId } from './store/gameStore';

type KeyPress = Pick<KeyboardEvent, 'code' | 'repeat' | 'target'>;

/** the inputs that take no letters: a key pressed on one is still the game's */
const LETTERLESS = new Set(['range', 'checkbox', 'radio', 'button', 'submit', 'color']);

/** whether a key went into a text field, where it is a letter */
export function isTyping(e: { target?: EventTarget | null }): boolean {
  const el = e.target as Partial<HTMLInputElement> | null | undefined;
  if (!el) return false;
  if (el.tagName === 'INPUT') return !LETTERLESS.has(el.type ?? 'text');
  return el.tagName === 'TEXTAREA' || el.isContentEditable === true;
}

/** whether a key's press is an order to the game at all: not typed into a field, not a held key's repeat, and not the
 *  key that Options is waiting to bind */
const isOrder = (e: KeyPress) => !e.repeat && !isTyping(e) && !isRebindListening();

/** whether this press is of the key that `action` is on */
export const pressed = (e: KeyPress, action: string): boolean =>
  isOrder(e) && useAppStore.getState().settings.keybinds[action] === e.code;

/** the action whose key was pressed, or null. Of two on one key, the first (what the rebind row warns of) */
export function actionOf(e: KeyPress): string | null {
  if (!isOrder(e)) return null;
  const kb = useAppStore.getState().settings.keybinds;
  return Object.keys(kb).find((a) => kb[a] === e.code) ?? null;
}

interface Hotkey {
  when: (st: GameState) => boolean;
  press: (st: GameState) => void;
}

/** opens a panel, or shuts it again */
const panel = (id: PanelId, when = awake): Hotkey => ({ when, press: (st) => st.setPanel(st.panel === id ? 'none' : id) });

export const HOTKEYS: Record<string, Hotkey> = {
  inventory: panel('inventory'),
  craft: panel('crafting'),
  quests: panel('quests'),
  skills: panel('skills'),
  emotes: panel('emotes', afoot),
  roster: panel('villagers', afoot),
  lore: panel('chronicle', afoot),
  bestiary: panel('bestiary', afoot),
  build: {
    when: (st) => !st.paused && st.panel === 'none' && !st.interior && (!st.destination || !!st.claimedWorlds[st.destination]),
    press: (st) => st.setBuildMode(!st.buildMode),
  },
  camera: { when: afoot, press: (st) => st.setCameraMode(st.cameraMode === 'fps' ? 'third' : 'fps') },
  // writes down whatever the crosshair is on: nothing, unless it is a foe not written up yet (scanTarget)
  scan: { when: inPlay, press: (st) => st.scanTarget() },
  // the order wheel is no panel: a panel lets go of the pointer, and a routine order should not interrupt the look
  // about. Held open here, steered by the mouse (components/fps/input/usePointerLock.ts), given as the key comes up
  tactics: { when: (st) => inPlay(st) && !commandWheel.open, press: () => openWheel(DEFENDER_ORDER_COUNT) },
  photoMode: { when: inPlay, press: (st) => st.setPhotoMode(!st.photoMode) },
  // (a room and the arena are shown whole, however far the map is set to show)
  minimap: {
    when: (st) => inPlay(st) && !st.interior && st.destination !== 'arena',
    press: () => {
      const { settings, updateSettings } = useAppStore.getState();
      updateSettings({ mapReach: settings.mapReach === 'near' ? 'far' : 'near' });
    },
  },
  help: { when: inPlay, press: () => useAppStore.getState().push('help') },
  swapWeapon: { when: inPlay, press: () => cycleWeapon() },
  // each weapon has a key of its own, by its name in the table of keys
  ...Object.fromEntries(WEAPON_SLOTS.map((slot): [string, Hotkey] => [slot, { when: inPlay, press: () => readyWeapon(slot) }])),
  // what the place offers (its ground to claim, its trial) is taken up by holding the key, and not at a touch: offers.ts
  accept: { when: inPlay, press: () => holdOffer() },
  // (whoever flies about with Photo Mode's camera, or is in a room with walls all round, has nobody in sight)
  mark: { when: (st) => inPlay(st) && !st.photoMode && !st.interior, press: askToMark },
};

/** whether an action can be done just now */
export const canDo = (action: string, st: GameState = useGameStore.getState()): boolean => !!HOTKEYS[action]?.when(st);

/** does what the key of an action does, for whoever has no keys: a button on a touch screen */
export function act(action: string): void {
  const st = useGameStore.getState();
  if (canDo(action, st)) HOTKEYS[action].press(st);
}

/** what the open window lets go of first, before a step back shuts it: a plate that one holds, say */
let first: (() => void) | null = null;
/** Has the next step back do this instead of shutting the window, until the answer is called (hud/GameWindow.tsx, `useLetGo`). */
export function beforeShutting(letGo: () => void): () => void {
  first = letGo;
  return () => { if (first === letGo) first = null; };
}
/** a step back out of the open panel: Escape, or a gamepad's button */
export function leavePanel(): void {
  if (first) first();
  else useGameStore.getState().setPanel('none');
}

/** Escape: out of the panel, else out of the build view, else into the pause menu or out of it */
function escape(st: GameState) {
  closeWheel();
  if (st.panel !== 'none') leavePanel();
  else if (st.buildMode) st.setBuildMode(false);
  else st.setPaused(!st.paused);
}

/** a key goes down, anywhere in the game's window */
export function pressKey(e: KeyPress) {
  if (e.code === 'Escape') {
    if (!e.repeat) escape(useGameStore.getState());
    return;
  }
  act(actionOf(e) ?? '');
}

/** a key comes up: the order wheel's gives the order the pointer is on, if the game is still in play */
export function releaseKey(e: Pick<KeyboardEvent, 'code'>) {
  const { accept, tactics } = useAppStore.getState().settings.keybinds;
  if (e.code === accept) letOfferGo();
  if (!commandWheel.open || e.code !== tactics) return;
  const pick = commandWheel.choice;
  closeWheel();
  if (pick >= 0 && inPlay(useGameStore.getState())) giveDefenderOrder(pick);
}

/** a window that is left never hears the keys that were down come up: no order is given, and no offer taken up */
export function dropKeys() {
  closeWheel();
  letOfferGo();
}
