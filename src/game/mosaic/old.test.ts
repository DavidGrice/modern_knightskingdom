// Every talent that a knight had learned with points is awake on the shield that is laid for him. A few dozen knights in
// every run; `KNIGHTS=500 npx vitest run src/game/mosaic/old.test.ts` asks as many of each kind (some minutes).
import { expect, it } from 'vitest';
import { mulberry32, pickWith } from '@/lib/rng';
import { xpForLevel } from '../data/ranks';
import { TALENTS } from '../data/skillTree';
import { FRESH_MOSAIC, mended, stonesAt, type Levels } from './mosaic';
import { mosaicIn, ofOldKnight } from './old';
import { SKILL_IDS, TALENT_LEVELS } from './plates';
import { talentsOf } from './read';
import { SHIELDS } from './shields';
import { stonesLeft } from './stones';

const MANY = Number(process.env.KNIGHTS ?? 2);
const dice = mulberry32(Number(process.env.SEED ?? 5));
const between = (from: number, to: number) => from + Math.floor(dice() * (to - from + 1));
const each = (level: () => number): Levels => Object.fromEntries(SKILL_IDS.map((id) => [id, level()])) as Levels;

/** What he buys at random with his points, until nothing more can be had. As it was before the mosaics: a point for every
 *  level, a talent costs as many as its number among the four of its skill, and each asks for the one before it. */
function learnedBy(levels: Levels): string[] {
  const tree: string[] = [];
  let points = SKILL_IDS.reduce((sum, skill) => sum + levels[skill], 0);
  for (;;) {
    const open = TALENTS.filter(({ id, skill, tier }) => (
      !tree.includes(id) && (tier === 1 || tree.includes(`${skill}${tier - 1}`)) && levels[skill] >= TALENT_LEVELS[tier - 1] && tier <= points
    ));
    if (!open.length) return tree;
    const { id, tier } = pickWith(dice, open);
    tree.push(id);
    points -= tier;
  }
}

const some = (many: number, from: number, to: number) => () => {
  const chosen = new Set(Array.from({ length: many }, () => pickWith(dice, SKILL_IDS)));
  return { ...each(() => 0), ...Object.fromEntries([...chosen].map((id) => [id, between(from, to)])) };
};

it.each([
  ['a beginner', () => each(() => between(0, 3))],
  ['one who does a bit of everything', () => each(() => between(3, 6))],
  ['one on the way up', () => each(() => between(5, 8))],
  ['a master of all trades', () => each(() => between(9, 12))],
  ['one who learned all there is', () => each(() => 11)],
  ['one who is far beyond it', () => each(() => between(12, 30))],
  ['one of ups and downs', () => each(() => between(0, 14))],
  ['one who keeps to a single craft', some(1, 1, 40)],
  ['one who knows two or three', some(3, 6, 15)],
  ['a master of four, before the great shield', some(4, 11, 11)],
] as const)('no talent is lost: %s', { timeout: 30_000 + MANY * 5_000 }, (_, levelsOf) => {
  for (let n = 0; n < MANY; n++) {
    const levels = levelsOf(), learned = learnedBy(levels), m = ofOldKnight(levels, learned), about = JSON.stringify({ levels, learned });
    expect(talentsOf(m, levels), about).toEqual(expect.arrayContaining(learned));
    // and the shield itself wakes them: none needs to be kept awake by hand
    expect(m.old, about).toEqual([]);
    expect(mended(JSON.parse(JSON.stringify(m)))).toEqual(m);
    const places = Object.entries(m.laid[m.shield] ?? {}).flatMap(([id, spot]) => stonesAt(id, spot)!.map(({ place }) => place));
    expect(new Set(places).size).toBe(places.length);
    expect(places.every((place) => SHIELDS[m.shield].has[place])).toBe(true);
  }
});

it('is taken from the save as it is, or laid for the talents where there is none or what is there is none', () => {
  const levels = { ...each(() => 0), combat: 3 }, xp = Object.fromEntries(SKILL_IDS.map((id) => [id, xpForLevel(levels[id])])), skillTree = ['combat1'];
  const mine = { ...FRESH_MOSAIC, floor: 'star', laid: { knight: { 'combat.2': [3, 3, 0] } } };
  expect(mosaicIn({ xp, skillTree, mosaic: mine })).toEqual(mine);
  expect(mosaicIn({ xp, skillTree: [], mosaic: FRESH_MOSAIC })).toEqual(FRESH_MOSAIC); // (somebody took all plates off)
  for (const mosaic of [undefined, null, 0, 5, 'x', [], {}, { laid: 'x' }]) expect(talentsOf(mosaicIn({ xp, skillTree, mosaic }), levels), JSON.stringify(mosaic)).toEqual(skillTree);
  for (const broken of [undefined, null, 'x', 5, {}, [4, null]]) expect(mosaicIn({ xp, skillTree: broken }).old, JSON.stringify(broken)).toEqual([]);
});

it('a talent that no plate can wake stays awake all the same', () => {
  // (a save that somebody changed by hand: the levels do not allow what it has)
  const levels = each(() => 2), m = ofOldKnight(levels, ['combat1', 'combat4', 'made_up']);
  expect(m.old).toEqual(['combat4']);
  expect(talentsOf(m, levels)).toEqual(expect.arrayContaining(['combat1', 'combat4']));
});

it("the king's great shield is for 45 levels in all, and the first emblem for 40", () => {
  const at = (all: number) => ofOldKnight({ ...each(() => 0), combat: all }, []);
  expect(at(39)).toMatchObject({ shield: 'knight', made: [], poured: {} });
  expect(Object.keys(at(40).poured)).toEqual(['lion']);
  expect(at(45)).toMatchObject({ shield: 'great', made: ['great'] });
  expect(Object.keys(at(70).poured)).toEqual(['lion', 'keep']);
});

it('he owes no stone for a picture that is given to him, and his next level gives him ten to lay', () => {
  const levels = { ...each(() => 6), combat: 1 }, m = ofOldKnight(levels, []);
  expect(m).toMatchObject({ poured: {}, extra: {} }); // (37 levels)
  // the lion takes 144 black stones, 98 gold ones and 52 red ones; six levels gave 60, four gave 40
  const more = { ...each(() => 6), combat: 4 }, lion = ofOldKnight(more, []);
  expect(lion.extra).toMatchObject({ smithing: 84, combat: 12, farming: 38 });
  expect(stonesLeft(lion, more, 'smithing')).toBe(0);
  expect(stonesLeft(lion, { ...more, smithing: 7 }, 'smithing')).toBe(10);
  expect(stonesLeft(lion, more, 'mining')).toBe(60);
});
