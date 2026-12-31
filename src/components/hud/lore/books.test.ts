// @vitest-environment happy-dom
// The collection book, the report of a raid, and the emotes.
import '@/testing/page';
import { fireEvent, render, screen } from '@testing-library/react';
import { createElement as h } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { EMOTES } from '@/game/data/emotes';
import type { GameState } from '@/game/store/gameStore';
import { begin, game } from '@/testing/session';
import Panels from '../Panels';

const open = (more: Partial<GameState>) => { begin(more); return render(h(Panels)); };

describe('the collection book', () => {
  it('tells of the foes that one knows, and only of those', () => {
    open({ panel: 'bestiary', bestiary: ['bandit'] });
    expect(screen.getByRole('heading', { name: 'Foes: you know 1 of 10' })).toBeTruthy();
    const page = () => screen.getByRole('group').textContent;
    expect(page()).toMatch(/They have \d+ vigour\. A blow of theirs does [\d.]+ harm.*What helps: .*They may carry: .*You have not beaten one yet\.$/);
    expect(page()).not.toMatch(/undefined|_/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Not known yet' })[0]);
    expect(page()).toMatch(/^Look at a foe out in the world and press F\./);
  });
});

it('the report of a raid says what was lost, and is put away', () => {
  open({ panel: 'raidReport', raidReport: { shown: true, outcome: 'lost', away: true, lost: { wood: 3 }, recovered: {}, ruined: ['a hut', 'the bakery'], razed: [], downed: ['Wat'], from: 'the Reed Wolves', captain: null } as never });
  expect(screen.getByRole('dialog', { name: 'The raiders had the field' }).textContent).toMatch(/Word from home, while you were away: every defender went down.*The raidersThe Reed Wolves\..*What they took3 Wood Logs\..*A hut and the bakery\.Gone for goodNone\..*Wat\./);
  fireEvent.click(screen.getByRole('button', { name: 'I have read it' }));
  expect(game().panel).toBe('none');
});

it('an emote is played with a press', () => {
  open({ panel: 'emotes' });
  const playEmote = vi.fn();
  begin({ ...game(), panel: 'emotes', playEmote });
  render(h(Panels));
  fireEvent.click(screen.getAllByRole('button', { name: EMOTES[0].label }).at(-1)!);
  expect(playEmote).toHaveBeenCalledWith(EMOTES[0].clip);
});
