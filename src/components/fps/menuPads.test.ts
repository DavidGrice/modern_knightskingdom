import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuPads } from './GamepadMenuController';
import * as offers from '@/game/offers';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';

// The controller's menu buttons, a poll at a time, on a pad and a page made up for it.
const button = () => useAppStore.getState().settings.gamepadButtons;
const UP = 12, DOWN = 13;
const pad = { down: new Set<number>() };
const page = { roots: {} as Record<string, { id: string; clicks: number }[]>, focused: null as null | { id: string; clicks: number } };
let later: (() => void)[] = [];
const game = () => useGameStore.getState();

/** a poll with these buttons held */
const poll = (tick: () => void, ...held: number[]) => { pad.down = new Set(held); tick(); };
const items = (...ids: string[]) => ids.map((id) => {
  const el = { id, clicks: 0, focus: () => { page.focused = el; }, click: () => { el.clicks++; } };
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
      return root ? { querySelectorAll: () => page.roots[root] } : null;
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

  it('walks a menu by the d-pad and presses what it stands on: a panel, and the pause menu', () => {
    for (const [root, open] of [['.game-panel', { panel: 'inventory' }], ['.pause-overlay', { panel: 'none', paused: true }]] as const) {
      useGameStore.setState({ paused: false, panel: 'none' });
      page.focused = null;
      const [first, second, third] = page.roots[root] = items('first', 'second', 'third');
      const tick = menuPads();
      useGameStore.setState(open as never);
      poll(tick);
      later.splice(0).forEach((cb) => cb()); // a frame later, its DOM there: the first is focused
      expect(page.focused, root).toBe(first);
      poll(tick, DOWN);
      expect(page.focused, root).toBe(second);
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
});
