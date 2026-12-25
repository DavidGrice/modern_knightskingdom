import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '@/game/store/gameStore';
import { BUILDABLES, BUILD_CATEGORIES } from '@/game/data/buildables';
import type { CharacterConfig } from '@/game/types';
import BuildBar from './BuildBar';

// G-12b · the Build Bar offers a challenge ground's own piece (Buildable.onlyAt: Challenge II's wall, III's cannon) on
// that ground alone — read through each tab's count, which a server render shows for every tab at once.

// a server render reads a store's initial state: the bar here reads the store as it stands
vi.mock('@/game/store/gameStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/game/store/gameStore')>();
  const store = real.useGameStore;
  return { ...real, useGameStore: Object.assign((pick: (s: ReturnType<typeof store.getState>) => unknown) => pick(store.getState()), store) };
});

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };

/** each tab's count, by its label */
function counts(destination: string | null): Record<string, number> {
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ destination });
  const markup = renderToStaticMarkup(createElement(BuildBar));
  return Object.fromEntries([...markup.matchAll(/> ([^<]+?) <span class="build-tab-count">(\d+)<\/span>/g)].map((m) => [m[1].trim(), +m[2]]));
}

describe('the Build Bar, at home and on the challenge grounds', () => {
  it('Walls and Defense count the challenges\' pieces on their own grounds only; every other tab is the same everywhere', () => {
    const home = counts(null);
    expect(Object.keys(home)).toHaveLength(BUILD_CATEGORIES.length);
    const all = (c: string) => BUILDABLES.filter((b) => b.category === c).length;
    expect(home.Walls).toBe(all('walls') - 1);
    expect(home.Defense).toBe(all('defense') - 2); // and never the castle's gatehouse, which is nobody's to place
    expect(counts('challenge-2')).toEqual({ ...home, Walls: home.Walls + 1 });
    expect(counts('challenge-3')).toEqual({ ...home, Defense: home.Defense + 1 });
    expect(counts('challenge-1')).toEqual(home);
  });
});
