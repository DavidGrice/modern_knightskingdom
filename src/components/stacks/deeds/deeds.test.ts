// @vitest-environment happy-dom
// One's deeds: how far one has come among the ranks and what the next one asks for, and all that the game has counted, each
// count beside the greatest of its kind or on its way to the next level of a challenge.
import '@/testing/page';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createElement as h } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CHALLENGES } from '@/game/data/challenges';
import { KIND_LABEL } from '@/game/data/enemies';
import { RANKS, xpForLevel } from '@/game/data/ranks';
import { currentScreen, useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import type { LifetimeStats } from '@/game/types';
import DeedsStack, { farGone, lasted } from './DeedsStack';

const app = () => useAppStore.getState(), game = () => useGameStore.getState();
const done = (stats: Partial<LifetimeStats>) => useGameStore.setState({ stats: { ...game().stats, ...stats } });
/** so many levels of skill in all, some of them in combat, and the rest in woodcutting */
const learned = (levels: number, more: Partial<ReturnType<typeof game>> = {}) => {
  const fights = Math.floor(levels / 3);
  useGameStore.setState({ xp: { ...game().xp, combat: xpForLevel(fights), woodcutting: xpForLevel(levels - fights) }, ...more });
};
const open = (page?: string) => { render(h(DeedsStack)); if (page) fireEvent.click(screen.getByRole('tab', { name: page })); };
const share = (line: Element) => line.querySelector<HTMLElement>('.ui-bar')?.style.getPropertyValue('--v');
/** every line of a list: its name, its words, how much, and how long its bar is */
const lines = (list: HTMLElement) => within(list).getAllByRole('listitem').map((line) => [
  line.querySelector('b')!.textContent, line.querySelector('small')?.textContent.replace('\u00a0', ' '), line.querySelector('.ui-much')!.textContent, share(line),
]);

beforeEach(() => {
  localStorage.clear();
  game().newGame({ name: 'Rowan', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 });
  app().resetTo('game');
  app().push('stats');
});

describe('how much there is of a thing', () => {
  it('is said in the words one would say it in', () => {
    expect([0, 59, 60, 3599, 3600, 98_790, 4_442_400].map(lasted)).toEqual(['0 min', '0 min', '1 min', '59 min', '1 h 0 min', '27 h 26 min', '1,234 h 0 min']);
    expect([0, 839.6, 999.4, 999.5, 43_210].map(farGone)).toEqual(['0 m', '840 m', '999 m', '1.0 km', '43.2 km']);
  });
});

describe('the way up through the ranks', () => {
  const road = () => within(document.querySelector<HTMLElement>('.ranks')!).getAllByRole('listitem');
  const wants = () => document.querySelector('.ui-note')!.textContent;

  it('is all in view: what one has been, what one is, and what is still ahead', () => {
    learned(12);
    useGameStore.setState({ dayCount: 1233 });
    open();
    expect(screen.getByText('Rowan, Squire of the realm, on day 1,234')).toBeTruthy();
    expect(road().map(({ textContent }) => textContent)).toEqual(RANKS.map(({ name }) => name));
    expect(road().map((rank) => rank.getAttribute('aria-current'))).toEqual([null, null, 'step', null, null, null]);
    expect(road().map((rank) => rank.className)).toEqual(['', '', '', 'ahead', 'ahead', 'ahead']);
    // four of the eight levels that a Knight needs beyond a Squire, and not yet the quest, which counts as one more
    expect(road().map((rank) => Number(share(rank)).toFixed(3))).toEqual(['1.000', '1.000', '1.000', (4 / 9).toFixed(3), '0.000', '0.000']);
  });

  it('says what the next one asks for', () => {
    const said = (levels: number, more?: Partial<ReturnType<typeof game>>) => { learned(levels, more); open(); const it = wants(); document.body.replaceChildren(); return it; };
    expect(said(0)).toBe('3 more levels of skill will make you a Laborer.');
    expect(said(7)).toBe('1 more level of skill will make you a Squire.');
    expect(said(12)).toBe("4 more levels of skill and the quest Knight's Arms will make you a Knight.");
    expect(said(20)).toBe("The quest Knight's Arms will make you a Knight.");
    expect(said(30, { completedQuests: ['knights_arms'] })).toBe("The quest Paladin's Keep will make you a Paladin.");
    expect(said(50, { completedQuests: ['knights_arms', 'paladins_keep'] })).toBe('Cedric in chains will make you a Marshal.');
    expect(said(50, { completedQuests: ['knights_arms', 'paladins_keep'], cedricCaptures: 1 })).toBe('There is no higher rank in the realm.');
  });
});

describe('what the game has counted', () => {
  it('is a life so far, and what came from the land, each beside the greatest of it', () => {
    done({
      playtimeSec: 3900, distanceMeters: 1240, buildingsPlaced: 312, resourcesGathered: 1204, kills: 57, dungeonsCleared: 2, itemsCrafted: 31, goldEarnedLifetime: 12_345,
      nodesHarvested: { tree: 40, rock: 10, herb: 25 },
    });
    open();
    const [life, land] = [...document.querySelectorAll<HTMLElement>('.deeds')];
    expect(lines(life)).toEqual([
      ['Time played', undefined, '1 h 5 min', undefined], ['Distance traveled', undefined, '1.2 km', undefined], ['Pieces built', undefined, '312', undefined],
      ['Goods gathered', undefined, '1,204', undefined], ['Foes beaten', undefined, '57', undefined], ['Crypts cleared', undefined, '2', undefined],
      ['Things crafted', undefined, '31', undefined], ['Gold earned', undefined, '12,345', undefined],
    ]);
    expect(within(screen.getByRole('region', { name: 'From the land' })).getByRole('list')).toBe(land);
    expect(lines(land)).toEqual([['Trees felled', undefined, '40', '1'], ['Rocks broken', undefined, '10', '0.25'], ['Fish caught', undefined, '0', '0'], ['Herbs picked', undefined, '25', '0.625']]);
  });

  it('is the foes of every kind there is, also those one has not met', () => {
    done({ killsByKind: { bandit: 8, skeleton: 2 } });
    open('Foes');
    const foes = lines(within(screen.getByRole('tabpanel', { name: 'Foes' })).getByRole('list'));
    expect(foes.map(([name]) => name)).toEqual(Object.values(KIND_LABEL));
    expect(foes.filter(([, , much]) => much !== '0')).toEqual([['Skeleton', undefined, '2', '0.25'], ['Bandit', undefined, '8', '1']]);
    // before the first of them the bars are empty
    done({ killsByKind: {} });
    document.body.replaceChildren();
    open('Foes');
    expect(new Set(lines(screen.getAllByRole('list')[0]).map(([, , , along]) => along))).toEqual(new Set(['0']));
  });

  it('is the challenges, each on its way to the next level, or mastered', () => {
    done({ nodesHarvested: { tree: 10, rock: 55, fishing: 200, herb: 10 }, buildingsPlaced: 9, kills: 0 });
    open('Challenges');
    const list = within(screen.getByRole('tabpanel', { name: 'Challenges' })).getByRole('list'), all = lines(list);
    expect(all).toHaveLength(CHALLENGES.length);
    expect(all.slice(0, 5)).toEqual([
      ['Woodcutter', 'Trees chopped. 15 more for level I.', '10', '0.4'],
      ['Quarrier I', 'Rocks mined. 45 more for level II.', '55', '0.4'],
      ['Angler III', 'Fish caught. Mastered.', '200', '1'],
      ['Herbalist I', 'Herbs gathered. 40 more for level II.', '10', '0'],
      ['Architect', `${all[4][1]!.split('.')[0]}. 1 more for level I.`, '9', '0.9'],
    ]);
    // each has a mark of its own to be known by
    const marks = within(list).getAllByRole('listitem').map((line) => line.querySelector('.ico')?.innerHTML);
    expect(marks.filter(Boolean)).toHaveLength(CHALLENGES.length);
    expect(new Set(marks).size).toBe(CHALLENGES.length);
  });
});

describe('the window', () => {
  it('goes back to the game by its button and by Escape', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(currentScreen(app())).toBe('game');
    app().push('stats');
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(currentScreen(app())).toBe('game');
  });
});
