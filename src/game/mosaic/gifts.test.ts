import { describe, expect, it } from 'vitest';
import { FLOORS } from './floors';
import { FLOOR_GIFTS, NO_GIFTS, PATTERN_GIFTS, PICTURE_GIFTS, SHIELD_GIFTS, giftWords, giftsOf, raised, together } from './gifts';
import { FRESH_MOSAIC, type Levels, type Mosaic, type Spot } from './mosaic';
import { SKILL_IDS } from './plates';
import { PICTURES, PICTURE_IDS } from './pictures';
import { SHIELDS } from './shields';
import { partOf, pour } from './stones';
import type { SkillId } from '../types';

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
    expect(Object.fromEntries(PICTURE_IDS.map((id) => [id, [giftWords(PICTURE_GIFTS[id].whole), words(PICTURE_GIFTS[id].parts)]]))).toEqual({
      lion: ['Your guards do 10% more damage.', {
        farming: 'Your guards see a raider from 4 meters farther away.',
        smithing: 'Foes hurt your guards 10% less.',
        building: 'Taxes bring you 10% more gold.',
        combat: 'Each blow and shot of your guards does 1 more damage.',
        fishing: 'Your guards have 5 more health.',
      }],
      keep: ['Raiders do 10% less harm to whatever you have built at home.', {
        building: 'Your builders work 10% faster.',
        smithing: 'A thief in a raid carries off 5 goods fewer.',
        combat: 'The horn warns you of a raid 10 seconds earlier.',
        woodcutting: 'Every harvest gives 1 more wheat.',
        farming: 'Your caravans are back 25% sooner.',
        mining: 'Your miners bring 1 more home from every trip.',
        fishing: 'Your villagers need 3% less time for each trip.',
      }],
      dragon: ['The fire of a dragon does 25% less harm to your homestead.', {
        woodcutting: 'Your guards shoot at a dragon 25% faster.',
        combat: 'Your siege engines do 25% more damage to foes.',
        farming: 'A foe whom you mark shines 5 seconds longer.',
        building: 'Your tools and weapons wear 10% slower.',
        smithing: 'Everything hurts you 3% less.',
        mining: 'The chance of a raid on your homestead is 10% smaller.',
      }],
      bull: ['Every raid on your homestead brings 1 raider fewer.', {
        smithing: 'A bandit loses heart and runs with 1 more health left.',
        combat: 'Your guards run 10% faster.',
        building: 'A raider whom you have beaten lies there 3 seconds longer.',
        farming: 'Your prisoners pay 20% more for their freedom.',
        mining: 'A raid that you beat back leaves 2 more iron ore behind.',
      }],
      salmon: ['Your settlements pay you 25% more gold.', {
        fishing: 'Your fishermen bring 1 more home from every trip.',
        smithing: 'A fish that bites stays on your hook 0.2 seconds longer.',
        building: 'Prices are 3% better for you.',
        combat: "20% chance that a villager's supper costs your stores nothing.",
        farming: 'Wheat ripens 5% sooner.',
        woodcutting: 'A patch of herbs that grows back has 2 more in it.',
      }],
    });
  });

  it('a picture gives something in each color that it needs, and in no other', () => {
    for (const id of PICTURE_IDS) expect(Object.keys(PICTURE_GIFTS[id].parts).sort(), id).toEqual(Object.keys(PICTURES[id].parts).sort());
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

  it('is that of each part of a picture that is laid to its last stone, and of the whole picture beside them', () => {
    const plain = giftsOf(FRESH_MOSAIC, all(0)), knight = all(99);
    const eyes = pour(FRESH_MOSAIC, knight, 'lion', 'farming');
    expect(giftsOf(eyes, all(0))).toEqual({ ...plain, guardEyesPlus: 4 });
    expect(giftsOf(pour(FRESH_MOSAIC, knight, 'lion', 'farming', undefined, partOf(eyes, 'lion', 'farming')[1] - 1), all(0))).toEqual(plain);
    const lion = (Object.keys(PICTURES.lion.parts) as SkillId[]).reduce((m, skill) => pour(m, knight, 'lion', skill), FRESH_MOSAIC);
    expect(giftsOf(lion, all(0))).toEqual({
      ...plain, guardEyesPlus: 4, guardHurtTimes: 0.9, taxTimes: 1.1, guardMeleePlus: 1, guardHealthPlus: 5, guardTimes: 1.1,
    });
  });
});
