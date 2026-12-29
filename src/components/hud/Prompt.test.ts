// @vitest-environment happy-dom
// What the player can do: with what is before them (Prompt), and with the place they have come to (Offer).
import '@/testing/page';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameClock } from '@/game/clock';
import { biteWindowMs, fishingState } from '@/game/fishing';
import { mountGround, unmountGround } from '@/game/ground';
import { letOfferGo, HOLD_MS } from '@/game/offers';
import { pressKey, releaseKey } from '@/game/hotkeys';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { Prompt as Told } from '@/game/store/slices/uiSlice';
import { framesByHand } from '@/testing/frames';
import { plate } from '@/testing/ground';
import { begin, game } from '@/testing/session';
import Offer from './Offer';
import Prompt from './Prompt';

const { later } = framesByHand();
const settings = useAppStore.getState().settings;
beforeEach(() => {
  begin();
  useAppStore.setState({ settings });
  fishingState.phase = 'idle';
});
afterEach(() => { fishingState.phase = 'idle'; });

/** how far the ring round the key has closed */
const ring = () => {
  const hold = document.querySelector<HTMLElement>('.ui-hold');
  return hold && Number(hold.style.getPropertyValue('--hold'));
};

describe('a prompt', () => {
  const tell = (told: Partial<Told> | null) => act(() => useGameStore.setState({ prompt: told && { words: 'Chop the tree', key: 'E', held: false, aside: false, ...told } }));
  const words = () => document.querySelector('.ui-chip')?.textContent;

  it('names the key and what comes of it', () => {
    render(h(Prompt));
    expect(words()).toBeUndefined();
    tell({ words: 'Talk to Queen Leonora' });
    expect([words(), ring()]).toEqual(['ETalk to Queen Leonora', null]);
    tell({ words: 'The Field Cannon is being loaded', key: null }); // (nothing to be done about it)
    expect([words(), document.querySelector('kbd')]).toEqual(['The Field Cannon is being loaded', null]);
    tell(null);
    expect(words()).toBeUndefined();
  });

  it('is no other one for being told again: it is told at every frame', () => {
    const chop = (): Told => ({ words: 'Chop the tree', key: 'E', held: false, aside: false });
    game().setPrompt(chop());
    const told = game().prompt;
    game().setPrompt(chop());
    expect(game().prompt).toBe(told);
    game().setPrompt({ ...chop(), held: true });
    expect(game().prompt).toEqual({ ...told, held: true });
    game().setPrompt(null);
    expect(game().prompt).toBeNull();
  });

  it('has a ring round a key that is held, which closes meanwhile', () => {
    render(h(Prompt));
    tell({ held: true, key: 'Click' });
    expect([words(), ring()]).toEqual(['HoldClickChop the tree', 0]);
    act(() => useGameStore.setState({ actionProgress: 0.4 }));
    expect(ring()).toBe(0.4);
  });

  it('has the ring run out while a fish has bitten, and says nothing of holding then', () => {
    render(h(Prompt));
    tell({ words: 'Wait for a bite', held: true });
    fishingState.phase = 'waiting';
    act(() => useGameStore.setState({ actionProgress: 0.7 }));
    later();
    expect([words(), ring()]).toEqual(['HoldEWait for a bite', 0.7]);
    tell({ words: 'Draw it out', held: true });
    Object.assign(fishingState, { phase: 'biting', biteDeadline: gameClock.now() + biteWindowMs() / 4 });
    later();
    expect([words(), ring()]).toEqual(['EDraw it out', 0.25]);
  });

  it('stands aside if what it says can be done all the while', () => {
    const { container } = render(h('div', null, h('div', { id: 'middle' }, h(Prompt)), h('div', { id: 'quiet' }, h(Prompt, { aside: true }))));
    const where = () => [...container.querySelectorAll('.ui-chip')].map((chip) => [chip.parentElement!.id, chip.classList.contains('small')]);
    tell({});
    expect(where()).toEqual([['middle', false]]);
    tell({ words: 'Get off the horse', aside: true });
    expect(where()).toEqual([['quiet', true]]);
  });

  it('names another control in its words by what the player has it on', () => {
    useAppStore.setState({ settings: { ...settings, keybinds: { ...settings.keybinds, sprint: 'KeyU' } } });
    render(h(Prompt));
    tell({ words: 'Tilt at the quintain (gallop with {sprint})', key: null });
    expect(words()).toBe('Tilt at the quintain (gallop with U)');
  });
});

describe('what a place offers', () => {
  const come = () => {
    mountGround('template-01', plate(0, 4, 0, 50));
    act(() => useGameStore.setState({ destination: 'template-01', notifications: [] }));
    later();
  };
  const words = () => document.querySelector('.ui-chip')?.textContent;
  const CLAIM = "Claim the King's Approach", MORE = 'You get a plot to build on, right where you stand';
  const key = { code: 'Enter', repeat: false, target: null };

  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); });
  afterEach(() => { letOfferGo(); vi.useRealTimers(); unmountGround(); });

  it('is told with the key, and the ring round it closes as that is held', () => {
    render(h(Offer, { touch: false }));
    expect(words()).toBeUndefined();
    come();
    expect([words(), ring()]).toEqual([`HoldEnter${CLAIM} ${MORE}`, 0]);
    pressKey(key);
    act(() => { vi.advanceTimersByTime(HOLD_MS / 2); });
    later();
    expect(ring()).toBe(0.5);
    releaseKey(key); // (too soon)
    later();
    expect([ring(), game().claimedWorlds]).toEqual([0, {}]);
    pressKey(key);
    act(() => { vi.advanceTimersByTime(HOLD_MS); });
    later();
    expect(Object.keys(game().claimedWorlds)).toEqual(['template-01']);
    expect(words()).toBeUndefined();
  });

  it('is told with the button of a pad', () => {
    useAppStore.setState({ settings: { ...settings, inputMode: 'gamepad' } });
    render(h(Offer, { touch: false }));
    come();
    expect(words()).toBe(`HoldB${CLAIM} ${MORE}`);
  });

  it('is pressed by a finger', () => {
    render(h(Offer, { touch: true }));
    come();
    fireEvent.click(screen.getByRole('button', { name: `${CLAIM} ${MORE}` }));
    expect(Object.keys(game().claimedWorlds)).toEqual(['template-01']);
    later();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
