import { describe, expect, it } from 'vitest';
import { FLOORS } from '@/game/mosaic/floors';
import { FRESH_MOSAIC, type Laid, type Levels } from '@/game/mosaic/mosaic';
import { SKILL_IDS, claspOf } from '@/game/mosaic/plates';
import { readShield, talentsOf } from '@/game/mosaic/read';
import { SHIELDS } from '@/game/mosaic/shields';
import { PATTERNS, changeWords, fieldWords, gaveWay, giftInShort, goodsWords, plateWords, talentWords, talentsOfSkill } from './words';

const levels = (each: number): Levels => Object.fromEntries(SKILL_IDS.map((id) => [id, each])) as Levels;
/** a shield as it reads, and what is awake for it */
const read = (laid: Laid, at = levels(12)) => ({ reading: readShield('knight', laid, at), talents: talentsOf({ ...FRESH_MOSAIC, laid: { knight: laid } }, at) });

describe('a plate in words', () => {
  it('says what it counts for, how many stones it has, and which of them count double', () => {
    expect(plateWords('farming.1')).toBe('Farming 1: 3 stones.');
    expect(plateWords('farming.2')).toBe('Farming 2: 2 stones, 1 of them with a jewel that counts double.');
    expect(plateWords('farming.12')).toBe('Farming 12: 1 stone.');
    expect(plateWords(claspOf('mining', 'smithing'))).toMatch(/^Good ore: \d stones?, which count for Mining and Smithing/);
    expect(plateWords('emblem.lion')).toBe("The emblem of King Leo's Lion. It joins every field that touches it.");
    expect(plateWords('nothing')).toBe('');
  });
});

describe('what the shield says', () => {
  it('how a field stands, and what comes next: more of it, or a level', () => {
    const none = read({}, levels(6)).reading.fields.farming;
    expect(fieldWords('farming', none)).toBe('There is no Farming on your shield. At 3 it wakes Field Sense.');
    const low = read({ 'farming.1': [3, 3, 0], 'farming.2': [3, 4, 0], 'farming.4': [5, 4, 0] }, levels(4)).reading.fields.farming;
    expect(fieldWords('farming', low)).toMatch(/^The Farming field counts \d+\. Farming level 5 opens Rich Soil\.$/);
    expect(fieldWords('farming', { ...none, awake: 4 })).toBe('All four talents of Farming are awake.');
  });

  it('what each talent waits for', () => {
    const field = { ...read({}).reading.fields.combat, open: 2, awake: 1 };
    expect(talentsOfSkill('combat').map((talent) => talentWords(talent, field))).toEqual(['Awake', expect.stringMatching(/^At \d+$/), 'Level 8', 'Level 11']);
  });

  it('what has woken and what fell asleep, by name as long as there are few', () => {
    const bare = read({}, levels(4)), one = read({ 'farming.1': [3, 3, 0] }, levels(4));
    expect(one.talents).toEqual(['farming1']);
    expect(changeWords(bare, one)).toEqual({ better: true, words: 'Field Sense is awake: +10% Farming XP.' });
    expect(changeWords(one, bare)).toEqual({ better: false, words: 'Field Sense falls asleep.' });
    expect(changeWords(one, one)).toEqual({ better: false, words: '' });
    const many = (count: number) => ({ ...bare, talents: ['farming1', 'farming2', 'combat1', 'combat2', 'mining1'].slice(0, count) });
    expect(changeWords(many(2), bare).words).toBe('Field Sense and Rich Soil fall asleep.');
    expect(changeWords(bare, many(3)).words).toBe('Field Sense, Rich Soil and Battle Sense are awake.');
    expect(changeWords(bare, many(5)).words).toBe('5 talents are awake.');
    const band = { ...bare, reading: { ...bare.reading, patterns: ['band' as const] } };
    expect(changeWords(bare, band)).toEqual({ better: true, words: 'Band! 15 more stamina.' });
    expect(changeWords(band, bare)).toEqual({ better: false, words: 'Band is gone.' });
  });

  it('how many plates gave way', () => {
    expect([0, 1, 3].map(gaveWay)).toEqual(['', 'A plate gave way and is back in your hand.', '3 plates gave way and are back in your hand.']);
  });
});

describe('the small words', () => {
  it('name goods and gifts as they stand in a sentence', () => {
    expect(goodsWords({ wood: 12, iron_bar: 4 })).toBe('12 Wood Logs and 4 Iron Bars');
    expect(goodsWords({ stone: 20, gold: 30 })).toBe('20 Stone and 30 gold');
    expect(giftInShort({ vigourPlus: 2 })).toBe('2 more vigour');
    expect(Object.values(FLOORS).every(({ name }) => name === name.trim())).toBe(true);
  });

  it('tell how each pattern of each shield is laid', () => {
    for (const { patterns } of Object.values(SHIELDS)) for (const id of patterns) expect(PATTERNS[id].how, id).toMatch(/^[A-Z][^.]+$/);
  });
});
