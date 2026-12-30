'use client';
// Wave 15: gamepad panel navigation. v1 was a deliberately CLOSED slice —
// OPENING and CLOSING the same handful of panels the keyboard already
// toggles (mirrors GameScreen.tsx's keydown switch), NOT in-panel cursor/
// focus navigation.
//
// Wave 61 (H1) adds that in-panel navigation, at a real but honestly-scoped
// shape: re-reading every one of the 19 PanelId panels showed the
// overwhelming majority of their actionable controls are ALREADY real
// `<button>` elements — natively Tab/Shift-Tab-focusable and
// Enter/Space-activatable the instant pointer lock releases (the player's
// pointer-lock panel watcher, input/usePointerLock.ts, calls
// `releaseGameLock()` the moment any panel opens). That already
// worked today, silently, just invisibly (no focus-visible ring) and
// unreachable by a gamepad specifically, since a gamepad press synthesizes
// no DOM event at all. So rather than a bespoke system per panel, this is one
// generic roving-focus rove scoped to the `.game-panel` DOM subtree every
// panel already shares (confirmed: every one of the 19 panels' root element
// carries that exact class) — it covers all that already-`<button>` content
// for free, plus a short, separately-named pass (Panels.tsx, QuestLogPanel/
// EmoteWheel/NpcEquipPanel) added `tabIndex`+Enter/Space wiring to the
// specific onClick-`<div>` spots that weren't buttons. This also makes
// keyboard Tab+Enter an official, visible, working feature (see
// `.game-panel :focus-visible` in kk-legacy-panels.css), not just gamepad.
//
// Explicitly still out of scope, permanently: the two HTML5 drag-and-drop
// equip gestures (InventoryPanel's weapon row, NpcEquipPanel's Armory/gear
// tiles) — dragging itself is the one interaction pattern a gamepad genuinely
// cannot do without a full virtual cursor, so those two stay mouse/touch-only
// exactly as before (their CLICK half is in the rove; their DROP half isn't).
// Per-direction d-pad rebinding is also declined — see gamepadInput.ts's
// header comment.
//
// Mounted by GameScreen.tsx for as long as the game is on, in build mode and behind a panel too, exactly like the
// keyboard's Escape handler there. It polls on animation frames of its own and not in the world's (useFrame): the world
// draws no frames while the game is paused, and this is what gets a controller's player back out of the pause.
import { useEffect } from 'react';
import type { GamepadAction } from '@/game/data/gamepadInput';
import { leavePanel } from '@/game/hotkeys';
import { inPlay } from '@/game/inPlay';
import { holdOffer, letOfferGo } from '@/game/offers';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore, type PanelId } from '@/game/store/gameStore';

/** every element the rove/Tab should stop on inside an open panel — mirrors
 *  what a keyboard's own Tab order already reaches natively, so the two
 *  input methods land on exactly the same set. (Of a row of switches, `Seg`, it stops
 *  at each: a keyboard goes along them by its arrows.) */
const FOCUSABLE_SELECTOR = 'button:not(:disabled), input[type="radio"]:not(:disabled), [tabindex]:not([tabindex="-1"])';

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

/** A box of words that has more in it than it shows is read to its end before one goes on from it: whether there was more. */
function readOn(box: Element | null, way: number): boolean {
  if (!box?.matches('[role="group"]')) return false;
  const { scrollTop } = box;
  box.scrollTop += way * box.clientHeight * 0.75;
  return box.scrollTop !== scrollTop;
}

/** The controller's menu buttons, read once per call. What it keeps between calls is its own: which buttons were down
 *  (a press is told from a hold), and which menu it last saw open. */
export function menuPads(): () => void {
  let was: Record<number, boolean> = {};
  let menuWas: PanelId | 'pause' = 'none';

  return () => {
    const gp = navigator.getGamepads?.()?.[0];
    const now: Record<number, boolean> = {};
    // hand-rolled edge detector — a Gamepad object has no native down/up
    // event. A missing gp (never connected, or disconnected mid-session) reads
    // every button as not-pressed, which self-heals a stuck edge within one
    // poll exactly like the player's own pollGamepad (input/pads.ts) does for
    // movement. Every button is read at EVERY poll, whether or not its press
    // would do anything now: one skipped while paused, and held through it,
    // would read as a new press afterwards.
    const edge = (i: number) => {
      const down = !!gp?.buttons[i]?.pressed;
      now[i] = down;
      return down && !was[i];
    };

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
    } else if (was[gpBtn.accept] && !now[gpBtn.accept]) letOfferGo();

    // LB / Back-Select / L-stick-click: open/close the three panels above,
    // under the keyboard's own guard for them (GameScreen.tsx): not paused.
    for (const { action, panel } of TOGGLE_PANEL) {
      if (edge(gpBtn[action]) && !st.paused && !card) st.setPanel(st.panel === panel ? 'none' : panel);
    }

    // Wave 61 (H1) · roving focus, in the open panel or the pause menu
    const roveUp = edge(12);
    const roveDown = edge(13);
    const confirmEdge = edge(gpBtn.confirm);
    const menu = st.paused ? 'pause' : st.panel;
    const open = () => card ?? document.querySelector(menu === 'pause' ? '.pause-overlay' : '.game-panel, .game-window, .meeting-answers');
    const itemsOf = () => Array.from(open()?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);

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
          // (a window made of the kit has taken the focus itself: hud/GameWindow.tsx)
          if ((s.paused ? 'pause' : s.panel) === menu && !open()?.contains(document.activeElement)) itemsOf()[0]?.focus();
        });
      }
    } else if ((card || menu !== 'none') && (roveUp || roveDown || confirmEdge)) {
      const items = itemsOf();
      if (items.length > 0) {
        if (roveUp || roveDown) {
          const at = items.indexOf(document.activeElement as HTMLElement), way = roveDown ? 1 : -1;
          if (at === -1 || !readOn(items[at], way)) items[at === -1 ? 0 : (at + way + items.length) % items.length].focus();
        }
        // `confirm` (default A) activates whatever's currently focused — a
        // real DOM `.click()`, so it fires the exact same onClick a mouse
        // click or a keyboard Enter/Space (via onKeyActivate, see
        // components/ui/a11yClick.ts) already would, no separate action table.
        if (confirmEdge) (document.activeElement as HTMLElement | null)?.click();
      }
    }

    was = now;
  };
}

export default function GamepadMenuController() {
  useEffect(() => {
    const poll = menuPads();
    let raf = requestAnimationFrame(function tick() {
      poll();
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  return null;
}
