// @vitest-environment happy-dom
// The window of the lore: what has happened, and what was said to them.
import '@/testing/page';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { expect, it, vi } from 'vitest';
import { NPCS } from '@/game/data/npcs';
import { useGameStore } from '@/game/store/gameStore';
import type { Happening } from '@/game/types';
import { audio } from '@/lib/audio';
import { begin } from '@/testing/session';
import Panels from '../Panels';
import { daysOf } from './LoreWindow';

const CHRONICLE: Happening[] = [{ kind: 'newcomer', day: 2, name: 'Edda' }, { kind: 'raidWon', day: 5, name: 'the Reed Wolves' }, { kind: 'newcomer', day: 5, name: 'Osric' }];

it('has the last day first, and within a day what came last', () => {
  expect(daysOf(CHRONICLE)).toEqual([
    [5, ['Osric came to live at your homestead.', 'The Reed Wolves raided your homestead and were beaten back.']],
    [2, ['Edda came to live at your homestead.']],
  ]);
});

it('leaves out what only a newer game has words for', () => {
  expect(daysOf([{ kind: 'eclipse', day: 1 } as unknown as Happening])).toEqual([]);
});

it('tells what has happened day by day, or that nothing has yet', () => {
  begin({ panel: 'chronicle', chronicle: CHRONICLE });
  render(h(Panels));
  expect(within(screen.getByRole('region', { name: 'Day 6' })).getByText('Osric came to live at your homestead.')).toBeTruthy();
  act(() => useGameStore.setState({ chronicle: [] }));
  expect(screen.getByText(/^Nothing has happened yet/)).toBeTruthy();
});

it('plays again what somebody one has met has said, and says of the others only that one has to go and see them', () => {
  const played = vi.spyOn(audio, 'playVoice').mockImplementation(() => null as never), tellers = NPCS.filter(({ loreLines }) => loreLines?.length), [one, other] = tellers;
  begin({ panel: 'chronicle', loreSeen: [one.id] });
  render(h(Panels));
  fireEvent.click(screen.getByRole('tab', { name: 'What was said' }));
  expect(screen.getByText(new RegExp(`You have heard 1 of ${tellers.length}\\.$`))).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: `Hear it: ${one.loreLines![0].text}` }));
  expect(played).toHaveBeenCalledWith(one.loreLines![0].sound, 0.9);
  expect([screen.queryByText(other.loreLines![0].text), !!screen.getByText(new RegExp(`^Go and speak with ${other.name}`))]).toEqual([null, true]);
});
