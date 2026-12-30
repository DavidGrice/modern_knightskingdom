// @vitest-environment happy-dom
// What the Roster says of how content somebody is.
import '@/testing/page';
import { render } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, expect, it } from 'vitest';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding, Villager } from '@/game/types';
import { begin, game } from '@/testing/session';
import { Content } from './VillagersPanel';

const WAT: Villager = { id: 'v1', name: 'Wat', job: 'miner' }, FIRE: PlacedBuilding = { id: 'f1', type: 'campfire', x: 30, z: 30, rot: 0, built: 1 };
const says = (who: Villager) => {
  useGameStore.setState({ villagers: [who] });
  const { container, unmount } = render(h(Content, { who, realm: game() })), words = container.textContent;
  unmount();
  return words;
};

beforeEach(() => {
  begin({ nodes: [], buildings: [FIRE], chronicle: [] });
  worldEnv.dayCount = 9;
  return () => { worldEnv.dayCount = 0; };
});

it('names what they have, what that does for their work with their supper in it, and what they would like', () => {
  expect(says(WAT)).toBe('Content with a fire in the evening and quiet days: works 2% faster for it. Would like a hut of their own, supper, a seat at a long table and a feast.');
  // (a tenth less time for the supper, and a hundredth for each of the three)
  expect(says({ ...WAT, ateOn: 9 })).toContain('Content with supper, a fire in the evening and quiet days: works 13% faster for it.');
});

it('says nothing of work to somebody without a trade, and nothing at all to a guard', () => {
  expect(says({ ...WAT, job: 'idle' })).toMatch(/^Content with a fire in the evening and quiet days\. Would like/);
  expect(says({ ...WAT, job: 'defender' })).toBe('');
});
