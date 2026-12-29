// What the Chronicle shows of what has happened.
import { expect, it } from 'vitest';
import type { Happening } from '@/game/types';
import { daysOf } from './ChroniclePanel';

it('has the last day first, and within a day what came last', () => {
  expect(daysOf([
    { kind: 'newcomer', day: 2, name: 'Edda' }, { kind: 'raidWon', day: 5, name: 'the Reed Wolves' }, { kind: 'newcomer', day: 5, name: 'Osric' },
  ])).toEqual([
    [5, ['Osric came to live at your homestead.', 'The Reed Wolves raided your homestead and were beaten back.']],
    [2, ['Edda came to live at your homestead.']],
  ]);
});

it('leaves out what only a newer game has words for', () => {
  expect(daysOf([{ kind: 'eclipse', day: 1 } as unknown as Happening])).toEqual([]);
});
