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

it('has what the ravens brought, says how many are new, and counts them as read once one has seen them', () => {
  begin({ panel: 'chronicle', ravens: [{ kind: 'settler', day: 3, world: 'template-08', name: 'Wat' }, { kind: 'fallen', day: 4, world: 'template-08', name: 'outlaws' }] });
  render(h(Panels));
  expect(within(screen.getByRole('region', { name: 'Day 5' })).getByText(/^Outlaws have taken your settlement at the Old Ruins\./)).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Ravens (2)' })).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'The realm' }));
  expect(screen.getByRole('tab', { name: 'Ravens' })).toBeTruthy();
});

it('shows how each settlement stands', () => {
  begin({
    panel: 'chronicle',
    settlements: { 'template-08': { since: 0, lastCollectedAt: 0, siege: { day: 0, at: 0, house: 'cedric', band: null } } },
    villagers: [{ id: 'a', name: 'Osric', job: 'defender', garrison: 'template-08', hurtUntil: 99 }, { id: 'b', name: 'Edda', job: 'miner', world: 'template-08' }],
  });
  render(h(Panels));
  fireEvent.click(screen.getByRole('tab', { name: 'The realm' }));
  for (const words of ['Under siege', 'Osric (wounded).', 'Edda.', 'Nothing, as long as the raiders are there.']) expect(screen.getByText(words)).toBeTruthy();
});
