import { describe, expect, it } from 'vitest';
import { FLOORS } from './floors';
import { FLOOR_GIFTS, NO_GIFTS, PATTERN_GIFTS, SHIELD_GIFTS, giftWords, giftsOf, raised, together } from './gifts';
import { FRESH_MOSAIC, type Levels, type Mosaic, type Spot } from './mosaic';
import { SKILL_IDS } from './plates';
import { SHIELDS } from './shields';

const all = (level: number): Levels => Object.fromEntries(SKILL_IDS.map((id) => [id, level])) as Levels;

describe('what shields, patterns and floors give', () => {
  it('is one thing each, said in a sentence', () => {
    const words = (table: Readonly<Record<string, object>>) => Object.fromEntries(Object.entries(table).map(([id, gift]) => [id, giftWords(gift)]));
    expect(words(SHIELD_GIFTS)).toEqual({
      knight: '1 more vigour.',
      kite: 'Blocking a blow costs 25% less stamina.',
      round: 'Arrows hurt you 20% less.',
      builder: 'Every hammer swing counts 10% more.',
      great: '3 more vigour.',
    });
    expect(words(PATTERN_GIFTS)).toEqual({
      band: '15 more stamina.',
      pillar: '2 more vigour.',
      cross: '1 more damage with every melee weapon.',
      spear: '50% more damage to a foe who is not hurt yet.',
      ring: 'Vigour comes back twice as fast.',
      courses: '10% chance of one more log, stone, herb or fish when you gather.',
      border: 'Everything hurts you 5% less.',
      seven: '5% more experience in every skill.',
    });
    expect(words(FLOOR_GIFTS)).toEqual({
      star: 'Your villagers need 5% less time for each trip.',
      wheel: 'You ride 10% faster.',
      rose: 'Prices are 5% better for you.',
    });
    expect(Object.keys(SHIELD_GIFTS)).toEqual(Object.keys(SHIELDS));
    expect(Object.keys(FLOOR_GIFTS)).toEqual(Object.keys(FLOORS));
  });

  it('adds up what adds, and multiplies what multiplies', () => {
    expect(together([])).toEqual(NO_GIFTS);
    expect(together([{ vigourPlus: 1 }, { vigourPlus: 2, hurtTimes: 0.5 }, { hurtTimes: 0.5 }])).toEqual({ ...NO_GIFTS, vigourPlus: 3, hurtTimes: 0.25 });
  });

  it('is in the sum where an award is too small to show it, whatever the size of the awards', () => {
    const after = (many: number, award: number, times: number, had = 0) => {
      let xp = had;
      for (let i = 0; i < many; i++) xp += raised(xp, award, times);
      return xp - had;
    };
    for (const award of [1, 3, 8, 20, 37]) expect(after(100, award, 1.05)).toBe(105 * award);
    expect(after(100, 3, 1)).toBe(300);
    // from wherever one begins, to within the one point that is rounded
    for (const had of [1, 17, 20, 21, 4321]) expect(Math.abs(after(100, 3, 1.05, had) - 315)).toBeLessThanOrEqual(1);
  });

  it('is that of the shield one wears, its patterns, and the floor that lies', () => {
    expect(giftsOf(FRESH_MOSAIC, all(0))).toEqual({ ...NO_GIFTS, vigourPlus: 1, tripTimes: 0.95 });
    // nine blue places side by side at the top of the knight's shield: a four, a three and a two (fishing's 1st, 4th and 5th)
    const row: Record<string, Spot> = { 'fishing.1': [0, 0, 0], 'fishing.4': [0, 1, 0], 'fishing.5': [0, 2, 0] };
    expect(giftsOf({ ...FRESH_MOSAIC, laid: { knight: row } }, all(5)).staminaPlus).toBe(0);
    const m: Mosaic = { ...FRESH_MOSAIC, floor: 'wheel', shield: 'kite', made: ['kite', 'wheel'] };
    expect(giftsOf(m, all(0))).toEqual({ ...NO_GIFTS, blockStaminaTimes: 0.75, rideTimes: 1.1 });
  });
});
