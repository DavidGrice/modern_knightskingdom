'use client';
// The controller's menu buttons: they open and shut windows, and go along whatever can be pressed in the one that is open. The d-pad's
// up and down go from one to the next, `confirm` presses it, and left and right move a slider. It knows no window: it stops at
// what a keyboard's Tab stops at (FOCUSABLE_SELECTOR), inside the window that is open.
//
// Mounted by GameScreen.tsx for as long as the game is on, in build mode and behind a panel too, exactly like the
// keyboard's Escape handler there. It polls on animation frames of its own and not in the world's (useFrame): the world
// draws no frames while the game is paused, and this is what gets a controller's player back out of the pause.
import type { GamepadAction } from '@/game/data/gamepadInput';
import { leavePanel } from '@/game/hotkeys';
import { inPlay } from '@/game/inPlay';
import { holdOffer, letOfferGo } from '@/game/offers';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore, type PanelId } from '@/game/store/gameStore';
import { padButtonsDown } from './input/padInHand';
import { padInHand } from './input/padInHand';
import { goAlong, padPresses, pressable, takeUp, usePads } from './padPresses';

/** LB / Back-Select / Left-stick-click — matches KEYBIND_GROUPS' own
 *  "Panels" ordering (Inventory, Crafting, Quests are its first three). Only
 *  three: the research pass's own scoping call, not every panel a keyboard
 *  can reach — a deliberately small, honest slice.
 *
 *  Wave 33: `action`, not a raw button index: the index is rebindable, so it
 *  is read from the settings store at every poll. */
const TOGGLE_PANEL: { action: GamepadAction; panel: PanelId }[] = [
  { action: 'menuInventory', panel: 'inventory' },
  { action: 'menuCrafting', panel: 'crafting' },
  { action: 'menuQuests', panel: 'quests' },
];

/** The controller's menu buttons, read once per call. What it keeps between calls is its own: which buttons were down
 *  (`held`: at first; a press is told from a hold), and which menu it last saw open. */
export function menuPads(held?: ReadonlySet<number>): () => void {
  const pads = padPresses(held), along = goAlong();
  let menuWas: PanelId | 'pause' = 'none';

  return () => {
    const presses = pads(), { edge, released } = presses;

    const st = useGameStore.getState();
    const gpBtn = useAppStore.getState().settings.gamepadButtons;

    // a question (kit/Asking.tsx) comes before anything else: whatever is behind it is out of reach
    const card = document.querySelector('dialog[open]');
    const answerNo = () => card!.querySelector<HTMLElement>('button')!.click(); // (its first button always is the no)

    // Start: mirrors Escape's own cascade exactly (GameScreen.tsx) — close
    // whatever panel is open, else exit build mode, else toggle pause — so
    // the one gamepad "menu" button does what a keyboard player already
    // expects Esc to do.
    if (edge(gpBtn.pause)) {
      if (card) answerNo();
      else if (st.panel !== 'none') leavePanel();
      else if (st.buildMode) st.setBuildMode(false);
      else st.setPaused(!st.paused);
    }

    // B: back/cancel — closes whatever panel is open. Deliberately doesn't
    // also exit build mode or unpause (Start already covers that full
    // cascade) — B mirrors the ubiquitous controller "back" verb for the one
    // thing every panel already has a keyboard (Escape) and mouse
    // equivalent for.
    if (edge(gpBtn.cancel)) {
      if (card) answerNo();
      else if (st.panel !== 'none') leavePanel();
    }

    // B as well, but held: takes up what the place offers (game/offers.ts). `st` is from before this poll, so the press that
    // shuts a window is not the one that does it
    if (edge(gpBtn.accept)) {
      if (inPlay(st) && !card) holdOffer();
    } else if (released(gpBtn.accept)) letOfferGo();

    // LB / Back-Select / L-stick-click: open/close the three panels above,
    // under the keyboard's own guard for them (GameScreen.tsx): not paused.
    for (const { action, panel } of TOGGLE_PANEL) {
      if (edge(gpBtn[action]) && !st.paused && !card) st.setPanel(st.panel === panel ? 'none' : panel);
    }

    // Wave 61 (H1) · roving focus, in the open panel or the pause menu
    const menu = st.paused ? 'pause' : st.panel;
    const open = () => card ?? document.querySelector(menu === 'pause' ? '.pause-overlay' : '.game-window, .talk .ui-page');

    if (menu !== menuWas) {
      // A menu just opened, closed, or swapped for another (MenuTabs'
      // Satchel/Crafting/Quests/Abilities/Roster/Lore tabs are all just a
      // `setPanel` call too) — land focus on its first focusable element so
      // Tab, the rove below, and `confirm` all have somewhere real to start
      // instead of the page body. A frame later: this runs the instant the
      // store updates, before React has committed the new menu's own DOM.
      menuWas = menu;
      // (nothing is at hand in a talk on the road: it opens by itself, and the jump key would give a purse away)
      if (menu !== 'none' && menu !== 'meeting') {
        requestAnimationFrame(() => {
          const s = useGameStore.getState();
          // (a window made of the kit has taken the focus itself, hud/GameWindow.tsx; and a talk, so that none of its answers is at hand
          // before one has chosen, hud/talk/TalkFrame.tsx)
          const has = document.activeElement;
          if ((s.paused ? 'pause' : s.panel) !== menu || open()?.contains(has) || has?.matches('.talk')) return;
          const first = pressable(open())[0];
          if (padInHand()) takeUp(first);
          else first?.focus();
        });
      }
    } else if (card || menu !== 'none') along(presses, open);
  };
}

export default function GamepadMenuController() {
  usePads(() => menuPads(padButtonsDown()));
  return null;
}
