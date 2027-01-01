import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuPads } from './GamepadMenuController';
import { beforeShutting } from '@/game/hotkeys';
import * as offers from '@/game/offers';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';

// The controller's menu buttons, a poll at a time, on a pad and a page made up for it.
const button = () => useAppStore.getState().settings.gamepadButtons;
const UP = 12, DOWN = 13;
const pad = { down: new Set<number>() };
const page = { shown: undefined as object | undefined, roots: {} as Record<string, { id: string; clicks: number }[]>, focused: null as null | { id: string; clicks: number } };
let later: (() => void)[] = [];
const game = () => useGameStore.getState();

/** a poll with these buttons held */
const poll = (tick: () => void, ...held: number[]) => { pad.down = new Set(held); tick(); };
const items = (...ids: string[]) => ids.map((id) => {
  const el = { id, clicks: 0, focus: (how?: object) => { page.focused = el; page.shown = how; }, click: () => { el.clicks++; }, matches: () => false };
  return el;
});

beforeEach(() => {
  useGameStore.setState({ paused: false, panel: 'none', buildMode: false });
  Object.assign(page, { roots: {}, focused: null });
  later = [];
  vi.stubGlobal('navigator', { getGamepads: () => [{ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pad.down.has(i) })) }] });
  vi.stubGlobal('document', {
    get activeElement() { return page.focused; },
    querySelector: (sel: string) => {
      const root = sel.split(', ').find((one) => page.roots[one]);
      return root ? { querySelector: () => page.roots[root][0], querySelectorAll: () => page.roots[root], contains: (it: unknown) => it === root || page.roots[root].includes(it as never) } : null;
    },
  });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => later.push(cb));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("the controller's menu buttons", () => {
  it('Start pauses, and brings him back: once a press, however long it is held', () => {
    const tick = menuPads();
    poll(tick, button().pause);
    poll(tick, button().pause);
    expect(game().paused).toBe(true);
    poll(tick);
    poll(tick, button().pause);
    expect(game().paused).toBe(false);
  });

  it('Start closes a panel before it pauses, and B closes one', () => {
    const tick = menuPads();
    useGameStore.setState({ panel: 'inventory' });
    poll(tick, button().pause);
    expect([game().panel, game().paused]).toEqual(['none', false]);
    useGameStore.setState({ panel: 'quests' });
    poll(tick);
    poll(tick, button().cancel);
    expect(game().panel).toBe('none');
  });

  it('B held in play takes up what the place offers; the press that shuts a window does not', () => {
    const held = vi.spyOn(offers, 'holdOffer').mockImplementation(() => {}), gone = vi.spyOn(offers, 'letOfferGo').mockImplementation(() => {});
    const calls = () => [held.mock.calls.length, gone.mock.calls.length];
    const tick = menuPads(), { cancel } = button();
    expect(button().accept).toBe(cancel);
    poll(tick);
    poll(tick, cancel);
    poll(tick, cancel);
    expect(calls()).toEqual([1, 0]); // once a press
    poll(tick);
    poll(tick);
    expect(calls()).toEqual([1, 1]); // and once as it comes up: a keyboard's hold is not let go by a pad at rest
    useGameStore.setState({ panel: 'quests' });
    poll(tick, cancel);
    poll(tick, cancel);
    expect([game().panel, ...calls()]).toEqual(['none', 1, 1]);
    useGameStore.setState({ paused: true });
    poll(tick);
    poll(tick, cancel);
    expect(held).toHaveBeenCalledTimes(1);
  });

  it('opens and closes his three panels, but not while paused — nor does a button held through the pause open one after it', () => {
    const tick = menuPads();
    poll(tick, button().menuInventory);
    expect(game().panel).toBe('inventory');
    poll(tick);
    poll(tick, button().menuInventory);
    expect(game().panel).toBe('none');
    poll(tick);
    game().setPaused(true);
    poll(tick, button().menuInventory);
    game().setPaused(false);
    poll(tick, button().menuInventory);
    expect(game().panel).toBe('none');
  });

  it('walks a menu by the d-pad and presses what it stands on: a talk, a window, and the pause menu', () => {
    for (const [root, open] of [['.talk .ui-page', { panel: 'dialogue' }], ['.game-window', { panel: 'skills' }], ['.pause-overlay', { panel: 'none', paused: true }]] as const) {
      useGameStore.setState({ paused: false, panel: 'none' });
      Object.assign(page, { roots: {}, focused: null, shown: undefined });
      const [first, second, third] = page.roots[root] = items('first', 'second', 'third');
      const tick = menuPads();
      useGameStore.setState(open as never);
      poll(tick);
      later.splice(0).forEach((cb) => cb()); // a frame later, its DOM there: the first is focused
      expect(page.focused, root).toBe(first);
      poll(tick, DOWN);
      expect(page.focused, root).toBe(second);
      // (and it is seen to stand there, also when a mouse was used before)
      expect(page.shown, root).toEqual({ focusVisible: true });
      poll(tick);
      poll(tick, UP);
      poll(tick);
      poll(tick, UP); // round to the last
      expect(page.focused, root).toBe(third);
      poll(tick, button().confirm);
      poll(tick, button().confirm);
      expect([first.clicks, second.clicks, third.clicks], root).toEqual([0, 0, 1]);
    }
  });

  // (without this the first thing in every talk stood in a frame, for whoever has never seen a controller too)
  it('leaves a talk that has taken the focus itself as it is, until the d-pad goes down to its first', () => {
    const [first] = page.roots['.talk .ui-page'] = items('first', 'second'), [window_] = items('the talk');
    window_.matches = () => true;
    page.focused = window_;
    const tick = menuPads();
    useGameStore.setState({ panel: 'dialogue' });
    poll(tick);
    later.splice(0).forEach((cb) => cb());
    expect(page.focused).toBe(window_);
    poll(tick, DOWN);
    expect(page.focused).toBe(first);
  });

  it('reads a box of words to its end, and back to its beginning, before it goes on from it', () => {
    let top = 0;
    const [before, box, after] = page.roots['.game-window'] = items('before', 'box', 'after'), tick = menuPads();
    Object.defineProperties(box, {
      matches: { value: (of: string) => of === '[role="group"]' }, clientHeight: { value: 100 },
      scrollTop: { get: () => top, set: (to: number) => { top = Math.min(130, Math.max(0, to)); } },
    });
    useGameStore.setState({ panel: 'skills' });
    poll(tick);
    page.focused = box;
    const goes = (way: number) => { poll(tick, way); poll(tick); return [top, page.focused]; };
    expect([goes(DOWN), goes(DOWN), goes(DOWN)]).toEqual([[75, box], [130, box], [130, after]]);
    page.focused = box;
    expect([goes(UP), goes(UP), goes(UP)]).toEqual([[55, box], [0, box], [0, before]]);
  });

  it('leaves the focus where a window has put it, and begins at its first button from there', () => {
    const [first] = page.roots['.game-window'] = items('first', 'second');
    const tick = menuPads();
    useGameStore.setState({ panel: 'skills' });
    poll(tick);
    page.focused = '.game-window' as never; // (the window itself)
    later.splice(0).forEach((cb) => cb());
    expect(page.focused).toBe('.game-window');
    poll(tick, DOWN);
    expect(page.focused).toBe(first);
  });

  it('answers a question that is asked over a window, and touches nothing behind it', () => {
    const [behind] = page.roots['.game-window'] = items('behind'), [no, yes] = page.roots['dialog[open]'] = items('no', 'yes');
    const tick = menuPads();
    useGameStore.setState({ panel: 'skills' });
    poll(tick);
    page.focused = no; // (where the browser puts it)
    poll(tick, DOWN);
    expect(page.focused).toBe(yes);
    poll(tick);
    poll(tick, button().confirm);
    expect([behind.clicks, no.clicks, yes.clicks]).toEqual([0, 0, 1]);
    poll(tick);
    poll(tick, button().cancel);
    poll(tick);
    poll(tick, button().menuInventory);
    expect([no.clicks, game().panel]).toEqual([1, 'skills']);
    // the window can be gone before it is answered: whoever was knocked out meanwhile
    useGameStore.setState({ panel: 'none' });
    poll(tick);
    poll(tick, button().pause);
    expect([no.clicks, game().paused]).toEqual([2, false]);
  });

  it('B has a window let go of what it holds before it shuts it', () => {
    const letGo = vi.fn(), done = beforeShutting(letGo), tick = menuPads();
    useGameStore.setState({ panel: 'skills' });
    poll(tick);
    poll(tick, button().cancel);
    expect([letGo.mock.calls.length, game().panel]).toEqual([1, 'skills']);
    done();
    poll(tick);
    poll(tick, button().cancel);
    expect(game().panel).toBe('none');
  });
});
