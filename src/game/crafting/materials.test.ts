// Where what a weapon is made of comes from: every metal can be got somewhere, and the merchant buys what is too much of it.
import { expect, it } from 'vitest';
import { BOSS_VICTORY_REWARD } from '../bossEncounter';
import { LOOT_TABLES } from '../data/enemies';
import { BUY_OFFERS, SELL_PRICES } from '../data/trade';
import { ZERO_XP } from '../store/persistence';
import type { ItemId } from '../types';
import { standard } from './designs';
import { offerFor } from './forge';

it('outlaws carry leather and the traitors silver; black iron is what Cedric has, and star iron what falls with the dragons', () => {
  const carriedBy = (item: ItemId) => Object.entries(LOOT_TABLES).filter(([, purse]) => purse.some((it) => it.item === item && it.chance > 0 && it.min > 0)).map(([kind]) => kind);
  const wonFrom = (item: ItemId) => Object.entries(BOSS_VICTORY_REWARD).filter(([, { items }]) => items[item]).map(([boss, { items }]) => `${items[item]} from ${boss}`);
  const sold = (item: ItemId) => BUY_OFFERS.some((offer) => offer.item === item);
  expect((['leather', 'silver_bar', 'black_bar', 'star_bar'] as const).map((item) => [item, carriedBy(item), wonFrom(item), sold(item)])).toEqual([
    ['leather', ['bandit'], [], true],
    ['silver_bar', ['royal'], [], true],
    ['black_bar', ['mountedRaider', 'shieldedElite', 'siegeCrew'], ['2 from blackDragon', '4 from cedric'], false],
    ['star_bar', [], ['1 from dragon', '2 from blackDragon'], false],
  ]);
});

it('the merchant buys every bar', () => {
  const { metals } = offerFor(null, standard('sword', 'base'), { inventory: {}, unlocks: [], xp: ZERO_XP });
  const bars = metals.flatMap(({ has }) => Object.keys(has) as ItemId[]).filter((item) => item !== 'gold');
  expect(bars).toHaveLength(6);
  expect(bars.filter((item) => !SELL_PRICES[item])).toEqual([]);
});
