// @vitest-environment happy-dom
// The window of a talk on the road: who speaks, what they say, and that every hand can answer: a mouse, three keys, a pad.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuPads } from '@/components/fps/GamepadMenuController';
import { inTalk, useRoad } from '@/game/encounters/folk';
import { openTalk } from '@/game/encounters/talk';
import type { Folk, Page } from '@/game/encounters/types';
import { useAppStore } from '@/game/store/appStore';
import { framesByHand } from '@/testing/frames';
import { begin, game } from '@/testing/session';
import { readCss } from '@/testing/css';
import Panels from '../hud/Panels';

vi.mock('../character/VillagerPortrait', () => ({ PortraitFactory: () => null, usePortrait: () => null }));

const LOOK = { name: 'Hob', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const HOB = { id: 'road1', name: 'Hob', what: 'a peddler', look: LOOK } as Folk;
const does = { buy: vi.fn(() => 'thanks'), draw: vi.fn(), leave: vi.fn() };
/** down on the pad's cross */
const DOWN = 13;
const PAGES: Record<string, () => Page> = {
  hail: () => ({
    words: 'Wares!\nFresh from somewhere!',
    choices: [{ words: 'Buy them.', mark: 'coin', does: does.buy }, { words: 'Draw your weapon.', mark: 'swords', does: does.draw }, { words: 'Another day.', mark: 'close' }],
    leave: does.leave,
  }),
  thanks: () => ({ words: 'A pleasure.', choices: [{ words: 'Go well.', mark: 'hand' }] }),
};
const answers = () => screen.getAllByRole('button').map((b) => b.textContent);
const press = (code: string, more = {}) => fireEvent.keyDown(document.activeElement ?? window, { code, ...more });
/** somebody speaks, and the moment in which nothing is taken for an answer has passed */
function talk(who: Folk | null = HOB) {
  render(h(Panels));
  act(() => { openTalk(who, PAGES, 'hail'); });
  vi.advanceTimersByTime(400);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout'] });
  begin();
  useRoad.setState({ folk: [], things: [], talk: null });
  Object.values(does).forEach((f) => f.mockClear());
  return () => { vi.useRealTimers(); };
});

describe('the window of a talk', () => {
  it('says who speaks and what, and has the focus itself: Enter is no answer', () => {
    talk();
    const window_ = screen.getByRole('dialog', { name: 'Hob' });
    expect(document.activeElement).toBe(window_);
    expect(document.getElementById(window_.getAttribute('aria-describedby')!)!.textContent).toBe('Wares!\nFresh from somewhere!'); // (read out as it opens)
    expect(window_.textContent).toContain('a peddler');
    expect(window_.querySelector('.talk-words')!.textContent).toBe('Wares!\nFresh from somewhere!');
    expect(answers()).toEqual(['', 'Buy them.1', 'Draw your weapon.2', 'Another day.3']);
  });

  it('is answered with a click, and goes on to the next page', () => {
    talk();
    fireEvent.click(screen.getByRole('button', { name: 'Buy them.' }));
    expect(does.buy).toHaveBeenCalledOnce();
    expect(answers()).toEqual(['', 'Go well.1']);
    vi.advanceTimersByTime(400);
    fireEvent.click(screen.getByRole('button', { name: 'Go well.' }));
    expect([screen.queryByRole('dialog'), game().panel, inTalk.with]).toEqual([null, 'none', null]);
  });

  it('is answered with the keys 1 to 3, once a press', () => {
    talk();
    press('Digit4');
    press('Digit1', { repeat: true });
    expect(does.buy).not.toHaveBeenCalled();
    press('Digit2');
    expect([does.draw.mock.calls.length, does.leave.mock.calls.length, game().panel]).toEqual([1, 0, 'none']);
    press('Digit2');
    expect(does.draw).toHaveBeenCalledOnce();
  });

  it('takes no answer in its first moment, meant for something else', () => {
    render(h(Panels));
    act(() => { openTalk(HOB, PAGES, 'hail'); });
    press('Numpad1');
    fireEvent.click(screen.getByRole('button', { name: 'Draw your weapon.' }));
    expect([does.buy, does.draw].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    vi.advanceTimersByTime(400);
    press('Numpad1');
    expect(does.buy).toHaveBeenCalledOnce();
  });

  it('nor in the first moment of the next page, and has the focus again there', () => {
    talk();
    const first = screen.getByRole('button', { name: 'Buy them.' });
    first.focus();
    fireEvent.click(first);
    const window_ = screen.getByRole('dialog');
    expect([document.activeElement, window_.querySelector('[aria-live]')!.textContent]).toEqual([window_, 'A pleasure.']);
    vi.advanceTimersByTime(90);
    press('Digit1');
    fireEvent.click(screen.getByRole('button', { name: 'Go well.' }));
    expect(game().panel).toBe('meeting');
    vi.advanceTimersByTime(400);
    press('Digit1');
    expect(game().panel).toBe('none');
  });

  it('shut without an answer is leave taken, however it is shut, and once', () => {
    for (const shut of [
      () => fireEvent.click(screen.getByRole('button', { name: 'Close' })),
      () => fireEvent.click(screen.getByRole('button', { name: 'Another day.' })),
      () => act(() => { game().setPanel('none'); }),
      () => act(() => { game().setPanel('inventory'); game().setPanel('none'); }),
    ]) {
      does.leave.mockClear();
      const { unmount } = render(h(Panels));
      act(() => { openTalk(HOB, PAGES, 'hail'); });
      vi.advanceTimersByTime(400);
      shut();
      expect([does.leave.mock.calls.length, game().panel, useRoad.getState().talk]).toEqual([1, 'none', null]);
      unmount();
    }
  });

  it('is called by where it is, on the road or at home', () => {
    talk();
    const { getByRole } = within(screen.getByRole('dialog', { name: 'Hob' }));
    expect(getByRole('heading', { name: 'On the road' })).toBeTruthy();
    act(() => { openTalk(HOB, PAGES, 'hail', 'At your homestead'); });
    expect(getByRole('heading', { name: 'At your homestead' })).toBeTruthy();
  });

  it('can be of something that lies there, with nobody to show', () => {
    talk(null);
    expect(screen.getByRole('dialog', { name: 'On the road' }).querySelector('.ui-person')).toBeNull();
  });
});

describe('with a gamepad', () => {
  const { at } = framesByHand();
  afterEach(() => { Object.assign(navigator, { getGamepads: undefined }); });
  it('nothing is at hand until one steps down to it, and then the pad’s own button gives it', () => {
    const held = new Set<number>(), { confirm, cancel } = useAppStore.getState().settings.gamepadButtons;
    Object.assign(navigator, { getGamepads: () => [{ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.has(i) })) }] });
    const poll = menuPads(), push = (button: number) => { held.add(button); act(poll); held.delete(button); act(poll); };
    act(poll);
    talk();
    act(poll);
    at(1016);
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Hob' }));
    push(confirm);
    expect(game().panel).toBe('meeting');
    push(DOWN);
    expect(document.activeElement!.textContent).toContain('Buy them.');
    push(DOWN);
    push(confirm);
    expect([does.draw.mock.calls.length, game().panel]).toEqual([1, 'none']);
    act(() => { openTalk(HOB, PAGES, 'hail'); });
    push(cancel);
    expect([does.leave.mock.calls.length, game().panel]).toEqual([1, 'none']);
  });
});

it('names no size in pixels and no color of its own', () => {
  const says = readCss(`${import.meta.dirname}/../hud/talk/talk.css`).flatMap((r) => r.says.map(([what, value]) => `${what}: ${value}`));
  expect(says.length).toBeGreaterThan(10);
  expect(says.filter((line) => /\d(px|vw|vh)\b|#[0-9a-f]{3}|rgb|hsl/.test(line))).toEqual([]);
});
