// @vitest-environment happy-dom
// How the war has ended, as its window tells it.
import '@/testing/page';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ENDINGS, type EndingId } from '@/game/data/endings';
import { useGameStore } from '@/game/store/gameStore';
import EpilogueWindow from './EpilogueWindow';

const game = () => useGameStore.getState();
beforeEach(() => { game().newGame({ name: 'Test', hairSwatch: 5, torsoSwatch: 1, legsSwatch: 2 } as never); });
afterEach(cleanup);

it.each(Object.keys(ENDINGS) as EndingId[])('tells how it ended, and lets one play on: %s', (as) => {
  useGameStore.setState({ panel: 'epilogue', war: { leans: {}, moved: [], helped: {}, castle: 5, ending: { as, day: 11 } }, settlements: { 'template-07': { since: 0, lastCollectedAt: 0 } } });
  const { container } = render(createElement(EpilogueWindow));
  expect(container.textContent).toContain(ENDINGS[as].tale[0]);
  expect(container.textContent).toContain('It ended on day 12.');
  expect(container.textContent).toContain('The Frozen Pass.');
  expect(game().war.ending?.told).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Play on' }));
  expect(game().panel).toBe('none');
});
