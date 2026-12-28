// @vitest-environment happy-dom
// The cards that stand over the world: the pause, what is said when the game could not be saved as one leaves, and what is
// said when the world failed. A gamepad finds its way through them too.
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuPads } from '@/components/fps/GamepadMenuController';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import Pause, { WorldFailed } from './Pause';

const app = () => useAppStore.getState(), game = () => useGameStore.getState();
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const words = () => screen.getAllByRole('button').map(({ textContent }) => textContent);
const focused = () => document.activeElement?.textContent;

/** the pause, with a way out whose saving ends when the test says so, `well` or for a reason */
const rest = () => {
  let end = (_why: string | null) => {};
  const leave = vi.fn(() => new Promise<string | null>((answer) => { end = answer; })), without = vi.fn();
  render(h(Pause, { onLeave: leave, onLeaveUnsaved: without }));
  return { leave, without, ended: (why: string | null) => act(async () => { end(why); }) };
};

beforeEach(() => {
  localStorage.clear();
  game().newGame({ name: 'Rowan', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 });
  useGameStore.setState({ dayCount: 1233, paused: true });
  app().resetTo('game');
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('the pause', () => {
  it('says whose game rests, and a press of Enter goes on with it', () => {
    rest();
    expect(screen.getByRole('dialog', { name: 'Rest a while' }).querySelector('p')!.textContent).toBe('Rowan, day 1,234');
    expect(words()).toEqual(['Resume', 'Options', 'Your deeds', 'How to play', 'Save and leave']);
    expect(focused()).toBe('Resume');
    fireEvent.click(button('Resume'));
    expect(game().paused).toBe(false);
  });

  it('opens the options, the deeds and the help, and is still there when one comes back', () => {
    rest();
    for (const [name, to] of [['Options', 'options'], ['Your deeds', 'stats'], ['How to play', 'help']]) {
      fireEvent.click(button(name));
      expect(currentScreen(app()), name).toBe(to);
      app().pop();
      expect([currentScreen(app()), game().paused], name).toEqual(['game', true]);
    }
  });

  it('leaves once the game is saved, and does not begin to save it twice', async () => {
    const { leave, ended } = rest();
    fireEvent.click(button('Save and leave'));
    expect(button('Saving…').disabled).toBe(true);
    fireEvent.click(button('Saving…'));
    expect(leave).toHaveBeenCalledTimes(1);
    await ended(null);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('a game that could not be saved', () => {
  const refused = async () => {
    const it = rest();
    fireEvent.click(button('Save and leave'));
    await it.ended('the realm does not answer');
    return it;
  };

  it('is not left, and one is told why', async () => {
    await refused();
    expect(screen.getByRole('alertdialog', { name: 'Not saved' }).querySelector('p')!.textContent)
      .toBe('Your holdfast was not saved: the realm does not answer. You are still in the game, and nothing has been lost.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect([words(), focused()]).toEqual([['Back', 'Leave without saving', 'Try again'], 'Try again']);
    fireEvent.click(button('Back'));
    expect(screen.getByRole('dialog', { name: 'Rest a while' })).toBeTruthy();
    expect([button('Save and leave').disabled, focused()]).toEqual([false, 'Resume']);
  });

  it('can be saved again, or left as it is', async () => {
    const { leave, without, ended } = await refused();
    fireEvent.click(button('Try again'));
    expect(leave).toHaveBeenCalledTimes(2);
    expect(screen.getAllByRole<HTMLButtonElement>('button').map((it) => [it.textContent, it.disabled])).toEqual([['Back', true], ['Leave without saving', true], ['Saving…', true]]);
    await ended('there is no room left');
    expect(screen.getByRole('alertdialog').querySelector('p')!.textContent).toContain('was not saved: there is no room left.');
    expect(without).not.toHaveBeenCalled();
    fireEvent.click(button('Leave without saving'));
    expect(without).toHaveBeenCalledTimes(1);
    // and once it goes well there is nothing more to say
    fireEvent.click(button('Try again'));
    await ended(null);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('a gamepad', () => {
  const UP = 12, DOWN = 13;
  const held = new Set<number>();
  let frames: (() => void)[] = [];
  /** one press of a button, and what is asked for by the next frame */
  const press = (poll: () => void, ...buttons: number[]) => act(() => {
    held.clear();
    buttons.forEach((it) => held.add(it));
    poll();
    held.clear();
    poll();
    frames.splice(0).forEach((next) => next());
  });

  beforeEach(() => {
    held.clear();
    frames = [];
    Object.assign(navigator, { getGamepads: () => [{ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i) })) }] });
    vi.stubGlobal('requestAnimationFrame', (next: () => void) => frames.push(next));
  });
  afterEach(() => { Object.assign(navigator, { getGamepads: undefined }); });

  it('walks through the cards button by button, and presses them', async () => {
    const poll = menuPads(), confirm = app().settings.gamepadButtons.confirm;
    const { leave, ended } = rest();
    press(poll); // (the pause has just opened)
    expect(focused()).toBe('Resume');
    press(poll, DOWN);
    expect(focused()).toBe('Options');
    press(poll, UP);
    press(poll, UP);
    expect(focused()).toBe('Save and leave');
    press(poll, confirm);
    expect(leave).toHaveBeenCalledTimes(1);
    await ended('the realm does not answer');
    expect(focused()).toBe('Try again');
    press(poll, DOWN);
    expect(focused()).toBe('Back');
    press(poll, confirm);
    expect(focused()).toBe('Resume');
    press(poll, confirm);
    expect(game().paused).toBe(false);
  });
});

describe('a world that failed', () => {
  it('says that the game is safe, and Enter brings it back', () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});
    render(h(WorldFailed));
    expect(screen.getByRole('alertdialog', { name: 'The world has faltered' }).querySelector('p')!.textContent).toMatch(/Your last autosave is safe\.$/);
    expect([words(), focused()]).toEqual([['Reload'], 'Reload']);
    fireEvent.click(button('Reload'));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
