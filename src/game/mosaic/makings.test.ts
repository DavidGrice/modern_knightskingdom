import { describe, expect, it } from 'vitest';
import { ITEMS } from '../data/items';
import { FLOOR_IDS } from './floors';
import { PICTURE_IDS } from './pictures';
import { MAKINGS, levelsInAll, standingOf, theThing, type Thing } from './makings';
import { FRESH_MOSAIC, has, type Levels } from './mosaic';
import { SKILL_IDS } from './plates';
import { SHIELD_IDS } from './shields';

const levels = (sum: number): Levels => ({ ...Object.fromEntries(SKILL_IDS.map((id) => [id, 0])), combat: sum } as Levels);

describe('making shields, floors and pictures', () => {
  it('every one of them is one that everybody has, or has a plan and a price in goods the game knows', () => {
    const given = [...SHIELD_IDS, ...FLOOR_IDS, ...PICTURE_IDS].filter((id) => !MAKINGS[id]);
    expect(given).toEqual(['knight', 'star', 'lion', 'keep']);
    for (const id of given) expect(has(FRESH_MOSAIC, id), id).toBe(true);
    for (const id of Object.keys(MAKINGS) as Thing[]) expect(has(FRESH_MOSAIC, id), id).toBe(false);
    for (const { cost, levels: from } of Object.values(MAKINGS)) {
      expect(from).toBeGreaterThan(0);
      for (const [id, many] of Object.entries(cost)) expect([Object.hasOwn(ITEMS, id), many > 0]).toEqual([true, true]);
    }
  });

  it('each is called by its name in a sentence', () => {
    expect([...SHIELD_IDS, ...FLOOR_IDS, ...PICTURE_IDS].map(theThing)).toEqual([
      "the knight's shield", 'the kite shield', 'the round shield', "the builder's shield", "the king's great shield",
      'the Floor of the Star', 'the Floor of the Wheel', 'the Floor of the Rose',
      "the picture of King Leo's Lion", 'the picture of the Keep on the Hill', 'the picture of the Dragon', "the picture of Cedric's Bull", 'the picture of the Great Salmon',
    ]);
  });

  it('a plan comes with the levels, then goods are lacking, then it can be made, and then one has it', () => {
    const at = (sum: number, goods: object, m = FRESH_MOSAIC) => standingOf(m, levels(sum), goods, [], 'kite');
    const cost = { wood: 12, iron_bar: 4 };
    expect(levelsInAll(levels(8))).toBe(8);
    expect(at(7, { wood: 99, iron_bar: 99 })).toEqual({ is: 'later', levels: 8 });
    expect(at(8, { wood: 9 })).toEqual({ is: 'short', cost, lacks: { wood: 3, iron_bar: 4 } });
    expect(at(8, cost)).toEqual({ is: 'ready', cost });
    expect(at(0, {}, { ...FRESH_MOSAIC, made: ['kite'] })).toEqual({ is: 'has' });
    expect(standingOf(FRESH_MOSAIC, levels(0), {}, [], 'knight')).toEqual({ is: 'has' });
  });
});
