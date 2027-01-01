// @vitest-environment happy-dom
// A window that breaks is shut, and the game goes on; also one that breaks at the very moment it is shut.
import '@/testing/page';
import { act, render, screen } from '@testing-library/react';
import { createElement as h, useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '@/game/store/gameStore';
import { begin, game } from '@/testing/session';
import Panels from './Panels';

const broken = vi.hoisted(() => ({ as: '' }));
vi.mock('./satchel/SatchelWindow', () => ({
  default: function Satchel() {
    if (broken.as === 'drawn') throw new Error('broken');
    useEffect(() => () => { if (broken.as === 'shut') throw new Error('broken'); }, []);
    return h('p', null, 'the satchel');
  },
}));
vi.mock('./quests/QuestsWindow', () => ({ default: () => h('p', null, 'the quests') }));

const open = (panel: 'inventory' | 'quests' | 'none') => act(() => { useGameStore.setState({ panel }); });
const said = () => game().notifications.map(({ text }) => text);

beforeEach(() => {
  broken.as = '';
  vi.spyOn(console, 'error').mockImplementation(() => {});
  begin();
  render(h('main', null, h('p', null, 'the game'), h(Panels)));
});

describe('a window that breaks', () => {
  it('is shut with a word, and the next one opens', () => {
    broken.as = 'drawn';
    open('inventory');
    expect([game().panel, said()]).toEqual(['none', ['That panel broke and was closed. The game goes on.']]);
    open('quests');
    expect(screen.getByText('the quests')).toBeTruthy();
  });

  it('as it is shut takes nothing with it: neither the game nor the one that is opened in its place', () => {
    for (const next of ['none', 'quests', 'none'] as const) {
      broken.as = '';
      open('inventory');
      broken.as = 'shut';
      open(next);
      expect(screen.getByText('the game')).toBeTruthy();
      expect(screen.queryByText('the satchel')).toBeNull();
      expect(!!screen.queryByText('the quests')).toBe(next === 'quests');
      expect([game().panel, said()]).toEqual([next, []]);
    }
  });
});
