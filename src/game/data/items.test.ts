// How so much of a good is said (items.ts), and what a bill still wants of it (repair.ts).
import { describe, expect, it } from 'vitest';
import type { ItemId } from '../types';
import { billText, missingText } from '../repair';
import { BUILDABLES } from './buildables';
import { amountOf, goodName, goodsWords, ITEMS } from './items';

describe('so much of a good', () => {
  it.each<[ItemId, number, string]>([
    ['wood', 1, '1 Wood Log'], ['wood', 8, '8 Wood Logs'], ['iron_bar', 2, '2 Iron Bars'], ['arrow', 0, '0 Arrows'],
    ['stone', 1, '1 Stone'], ['stone', 5, '5 Stone'], ['bread', 3, '3 Fresh Bread'], ['fish_stew', 2, "2 Fisherman's Stew"],
    ['gold', 1, '1 gold'], ['gold', 60, '60 gold'],
    ['flowers', 1, '1 bundle of Wildflowers'], ['flowers', 3, '3 bundles of Wildflowers'],
    ['water_bucket', 1, '1 Pail of Water'], ['water_bucket', 2, '2 Pails of Water'],
  ])('%s: %i', (id, many, said) => { expect(amountOf(id, many)).toBe(said); });

  it('several of them, in a sentence', () => {
    expect(goodsWords({ wood: 12, iron_bar: 4 })).toBe('12 Wood Logs and 4 Iron Bars');
    expect(goodsWords({ stone: 20, gold: 30 })).toBe('20 Stone and 30 gold');
  });

  it('never ends on two s, whatever it is', () => {
    expect((Object.keys(ITEMS) as ItemId[]).map((id) => goodName(id, 2)).filter((name) => /ss$/.test(name))).toEqual([]);
  });
});

describe('a bill', () => {
  const bill = { wood: 6, stone: 4, iron_bar: 2, gold: 60 };

  it('is read as it stands', () => {
    expect(billText(bill)).toBe('6 Wood Logs, 4 Stone, 2 Iron Bars, 60 gold');
  });

  it('says what is still missing of it, and nothing of what is there', () => {
    expect(missingText(bill, {})).toBe('6 more Wood Logs, 4 more Stone, 2 more Iron Bars and 60 more gold');
    expect(missingText(bill, { wood: 5, stone: 9, iron_bar: 1, gold: 12 })).toBe('1 more Wood Log, 1 more Iron Bar and 48 more gold');
    expect(missingText(bill, { wood: 6, stone: 4, gold: 60 })).toBe('2 more Iron Bars');
    expect(missingText(bill, bill)).toBe('');
  });

  it('names a good for everything that can be built', () => {
    expect(BUILDABLES.filter(({ cost }) => /undefined|_/.test(billText(cost))).map(({ id }) => id)).toEqual([]);
  });
});
