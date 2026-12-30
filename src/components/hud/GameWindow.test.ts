// @vitest-environment happy-dom
// The frame of the windows one opens while one plays: what it is to a keyboard and a screen reader, and the row at its foot.
import '@/testing/page';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { begin, game } from '@/testing/session';
import GameWindow, { WINDOWS } from './GameWindow';

const settings = useAppStore.getState().settings;
beforeEach(() => {
  begin({ panel: 'skills' });
  useAppStore.setState({ settings });
  vi.stubGlobal('innerWidth', 1600);
  vi.stubGlobal('innerHeight', 900);
});
const show = () => render(h(GameWindow, { title: 'Abilities', children: h('button', null, 'Inside') }));

describe('a window over the world', () => {
  it('takes the focus as it opens, and gives it back as it shuts', () => {
    const before = document.body.appendChild(document.createElement('button'));
    before.focus();
    const { unmount } = show();
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Abilities' }));
    unmount();
    expect(document.activeElement).toBe(before);
    before.remove();
  });

  it('is shut by the button in its corner', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(game().panel).toBe('none');
  });

  it('has the windows that belong together at its foot, each with its key, and says which of them it is', () => {
    useAppStore.setState({ settings: { ...settings, keybinds: { ...settings.keybinds, quests: 'KeyQ' } } });
    show();
    const row = within(screen.getByRole('navigation', { name: 'Windows' })), buttons = row.getAllByRole('button');
    expect(buttons.map((it) => it.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Satchel I', 'Crafting C', 'Quests Q', 'Abilities K', 'Roster N', 'Lore L', 'Map M']);
    expect(buttons.filter((it) => it.getAttribute('aria-current') === 'page').map((it) => it.textContent)).toEqual(['Abilities K']);
    WINDOWS.forEach(({ id }, i) => {
      fireEvent.click(buttons[i]);
      expect(useGameStore.getState().panel).toBe(id);
    });
  });

  it('is over nearly all of a small window, and of any that is played with the fingers', () => {
    const small = () => { const { unmount } = show(), is = document.querySelector('.game-window')!.classList.contains('small'); unmount(); return is; };
    expect(small()).toBe(false);
    vi.stubGlobal('innerWidth', 390);
    expect(small()).toBe(true);
    vi.stubGlobal('innerWidth', 1600);
    useAppStore.setState({ settings: { ...settings, inputMode: 'touch' } });
    expect(small()).toBe(true);
  });
});
