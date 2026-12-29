import { describe, expect, it } from 'vitest';
import { mulberry32, pickWith } from '@/lib/rng';
import type { SkillId } from '../types';
import { ALL_SKILLS, BIT, SKILL_IDS, plateOf, type PlateId, type Stone } from './plates';
import { FRESH_MOSAIC, platesOf, stonesAt, type Laid, type Levels, type Mosaic, type Spot } from './mosaic';
import { FLOOR_IDS } from './floors';
import { givesWay } from './laying';
import { PICTURE_IDS } from './pictures';
import { patternsOn, readShield, talentsOf } from './read';
import { ROW, SHIELDS, SHIELD_IDS, type ShieldId } from './shields';

const levels = (each: number, but: Partial<Levels> = {}): Levels => ({ ...Object.fromEntries(SKILL_IDS.map((id) => [id, each])) as Levels, ...but });
/** the knight's shield, all skills at level 12 */
const read = (laid: Laid, shield: ShieldId = 'knight', at = levels(12)) => readShield(shield, laid, at);

describe('a field', () => {
  it('is what lies side by side in one color, and a jewel counts double', () => {
    expect(read({ 'farming.1': [0, 0, 0] }).fields.farming).toMatchObject({ counts: 3, awake: 1 });
    expect(read({ 'farming.1': [0, 0, 0], 'farming.2': [3, 0, 0] }).fields.farming).toMatchObject({ counts: 6, jewels: 1, places: [0, 1, 2, 3, 4] });
    // (corner to corner is not side by side)
    expect(read({ 'farming.1': [0, 0, 0], 'farming.2': [3, 1, 0] }).fields.farming).toMatchObject({ counts: 3, jewels: 0 });
  });

  it('wakes no more talents than the level allows', () => {
    const laid: Laid = { 'farming.1': [0, 0, 0], 'farming.2': [3, 0, 0], 'farming.4': [0, 1, 0], 'farming.9': [3, 1, 0] };
    for (const [level, awake] of [[1, 0], [2, 1], [4, 1], [5, 2], [12, 2]]) {
      expect(read(laid, 'knight', levels(level)).fields.farming).toMatchObject({ counts: 13, awake });
    }
  });

  it('gains by three edges against a metal, and a metal by three edges against a color', () => {
    // gold above, red below, three edges between them
    const { fields } = read({ 'farming.1': [0, 0, 0], 'combat.12': [0, 1, 0] });
    expect(fields.farming).toMatchObject({ counts: 5, liesWell: true });
    expect(fields.combat).toMatchObject({ counts: 5, liesWell: true });
    // red on green gains nothing, and neither does gold on silver
    expect(read({ 'woodcutting.1': [0, 0, 0], 'combat.12': [0, 1, 0] }).fields.combat).toMatchObject({ counts: 3, liesWell: false });
    expect(read({ 'farming.1': [0, 0, 0], 'building.4': [0, 1, 0] }).fields.farming).toMatchObject({ counts: 3, liesWell: false });
  });

  it('gains on a shield that was made for its skill', () => {
    const laid: Laid = { 'smithing.1': [2, 1, 0] };
    expect(read(laid, 'knight').fields.smithing).toMatchObject({ favored: true, counts: 5 });
    expect(read(laid, 'round').fields.smithing).toMatchObject({ favored: false, counts: 3 });
    expect(read({}, 'knight').fields.smithing.counts).toBe(0);
  });

  it('is joined across an emblem, which adds to every field that touches it, but not from one emblem to the next', () => {
    const one: Laid = { 'emblem.lion': [3, 3, 0], 'combat.7': [0, 4, 0], 'combat.12': [6, 4, 0], 'mining.1': [3, 2, 0] };
    const { fields } = read(one);
    expect(fields.combat).toMatchObject({ counts: 3 + 3 + 4, emblems: 1 });
    expect(fields.combat.places).toHaveLength(6);
    expect(fields.mining.counts).toBe(plateOf('mining.1')!.turns[0].length + 4);
    const two: Laid = { 'emblem.lion': [0, 0, 0], 'emblem.keep': [3, 0, 0], 'combat.7': [6, 1, 0], 'combat.12': [0, 3, 0] };
    expect(read(two).fields.combat).toMatchObject({ counts: 3 + 4, emblems: 1 });
  });

  it('a clasp belongs to both of its skills', () => {
    const { fields } = read({ 'clasp.combat.farming': [0, 0, 0], 'farming.1': [3, 0, 0], 'combat.12': [0, 1, 0] });
    expect(fields.farming.places).toHaveLength(6);
    expect(fields.combat.places).toHaveLength(6);
  });
});

/** the same rules once more, read from their words alone and without a care for speed */
function secondReader(shield: ShieldId, laid: Laid): number[] {
  const stones = Object.entries(laid).flatMap(([id, spot]) => stonesAt(id, spot)!.map(({ place, stone }) => ({ x: place % ROW, y: place >> 4, of: stone.of, jewel: stone.jewel, plate: id, emblem: id.startsWith('emblem') })));
  type S = (typeof stones)[number];
  const beside = (a: S, b: S) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  const metals = (1 << SKILL_IDS.indexOf('building')) | (1 << SKILL_IDS.indexOf('farming'));
  return SKILL_IDS.map((skill, i) => {
    const mine = stones.filter((s) => !s.emblem && s.of & (1 << i));
    let best = 0;
    for (const first of mine) {
      let field = [first], emblems: string[] = [];
      for (let grew = true; grew;) {
        const touched = [...new Set(stones.filter((s) => s.emblem && field.some((f) => beside(f, s))).map((s) => s.plate))];
        const next = mine.filter((s) => field.includes(s) || field.some((f) => beside(f, s)) || stones.some((e) => touched.includes(e.plate) && beside(e, s)));
        grew = next.length > field.length || touched.length > emblems.length;
        field = next;
        emblems = touched;
      }
      const metal = skill === 'building' || skill === 'farming';
      const edges = field.reduce((sum, f) => sum + stones.filter((s) => !s.emblem && beside(f, s) && !(s.of & (1 << i)) && (metal ? s.of & ~metals : s.of & metals)).length, 0);
      best = Math.max(best, field.length + field.filter((f) => f.jewel).length + (edges >= 3 ? 2 : 0) + emblems.length * 4 + (SHIELDS[shield].favors.includes(skill) ? 2 : 0));
    }
    return best;
  });
}

it('two readers agree on every shield, however it is laid', () => {
  const dice = mulberry32(11);
  for (let n = 0; n < 400; n++) {
    const shield = pickWith(dice, SHIELD_IDS), laid: Record<PlateId, Spot> = {};
    const at = Object.fromEntries(SKILL_IDS.map((id) => [id, Math.floor(dice() * 13)])) as Record<SkillId, number>;
    const m: Mosaic = { ...FRESH_MOSAIC, shield, floor: pickWith(dice, FLOOR_IDS), won: ['hook', 'ribbon'], poured: Object.fromEntries(PICTURE_IDS.filter(() => dice() < 0.5).map((id) => [id, 'f'.repeat(100)])) };
    for (const id of platesOf(m, at).map((id) => ({ id, at: dice() })).sort((a, b) => a.at - b.at).map((it) => it.id)) {
      for (let tries = 0; tries < 6; tries++) {
        const place = pickWith(dice, SHIELDS[shield].places), spot: Spot = [place % ROW, place >> 4, Math.floor(dice() * 4)];
        if (givesWay(shield, laid, id, spot)?.length !== 0) continue;
        laid[id] = spot;
        break;
      }
    }
    const { fields } = readShield(shield, laid, at);
    expect(SKILL_IDS.map((id) => fields[id].counts)).toEqual(secondReader(shield, laid));
  }
});

describe('patterns', () => {
  const COLORS: Record<string, number> = { g: BIT.woodcutting, p: BIT.mining, k: BIT.smithing, b: BIT.fishing, w: BIT.building, r: BIT.combat, y: BIT.farming, '*': ALL_SKILLS };
  /** what counts on a shield drawn row by row, a letter for each place; '.' is bare */
  const drawn = (id: ShieldId, ...rows: string[]) => {
    const { places, wide } = SHIELDS[id], board: (Stone | undefined)[] = [];
    for (const place of places) {
      const row = (rows[place >> 4] ?? '').padEnd(wide, '.'), of = COLORS[row[place % ROW]];
      if (of) board[place] = { x: 0, y: 0, of, jewel: false, plate: '' };
    }
    return patternsOn(SHIELDS[id], board);
  };

  it('a band is a row of the full width in one color, and an emblem goes with any', () => {
    expect(drawn('knight', '', '', 'yyyyyyyyy')).toEqual(['band']);
    expect(drawn('knight', '', '', 'yyy***yyy')).toEqual(['band']);
    expect(drawn('knight', '', '', 'yyyyyyyy.')).toEqual([]);
    expect(drawn('knight', '', '', 'yyyyryyyy')).toEqual([]);
    // (the lower rows are narrower: a full one is no band)
    expect(drawn('knight', '', '', '', '', '', '', '', '.yyyyyyy.')).toEqual([]);
  });

  it('a pillar runs from the top to the rim, and with a band of its color it is a cross', () => {
    const pillar = (middle: string) => Array.from({ length: 10 }, (_, y) => (y === 3 ? middle : '....r....'));
    expect(drawn('knight', ...pillar('....r....'))).toEqual(['pillar']);
    expect(drawn('knight', ...pillar('....r....').slice(1))).toEqual([]);
    expect(drawn('knight', ...pillar('rrrrrrrrr'))).toEqual(['band', 'pillar', 'cross']);
    // where a white band crosses a red pillar, one of the two is broken; a clasp of both would do
    expect(drawn('knight', ...pillar('wwwwwwwww'))).toEqual(['band']);
  });

  it('a spear is the middle of the kite, a ring goes around the heart of the round shield, courses are three full rows', () => {
    expect(drawn('kite', ...Array.from({ length: 12 }, () => '...g...'))).toEqual(['spear']);
    expect(drawn('kite', ...Array.from({ length: 11 }, () => '...g...'))).toEqual([]);
    expect(drawn('round', '', '', '..bbbbb..', '..b...b..', '..b.r.b..', '..b...b..', '..bbbbb..')).toEqual(['ring']);
    expect(drawn('round', '', '', '..bbbbb..', '..b...b..', '..b.r.b..', '..b...b..', '..bbbb...')).toEqual([]);
    expect(drawn('builder', 'wwwwwwww', '', 'pppppppp', '', 'rrrrrrrr')).toEqual(['courses', 'band']);
    expect(drawn('builder', 'wwwwwwww', '', 'pppppppp', '', 'rrrrrrr.')).toEqual(['band']);
  });

  it('a border is every place along the rim, whatever its color', () => {
    const rim = ['rgrgrgrgr', 'g.......r', 'r.......g', 'g.......r', 'r.......g', 'g.......r', 'rg.....rg', '.rg...rg.', '..rg.rg..', '...rgr...'];
    expect(drawn('knight', ...rim)).toEqual(['border']);
    expect(drawn('knight', ...rim.with(4, 'r........'))).toEqual([]);
  });

  it('all seven are three stones of every color, an emblem not among them', () => {
    expect(drawn('knight', 'rrrgggppp', 'kkkbbbwww', 'yyy')).toEqual(['seven']);
    expect(drawn('knight', 'rrrgggppp', 'kkkbbbwww', 'yy*')).toEqual([]);
  });

  it('count only on the shields that have them', () => {
    expect(drawn('great', ...Array.from({ length: 12 }, () => 'yyyyyyyyyyy'))).toEqual(['band', 'pillar', 'cross', 'border']);
    expect(drawn('round', ...Array.from({ length: 9 }, () => 'yyyyyyyyy'))).toEqual(['ring', 'band', 'border']);
  });
});

it('talents are named as the game knows them, and those of old stay awake', () => {
  const m: Mosaic = { ...FRESH_MOSAIC, laid: { knight: { 'combat.2': [0, 0, 0], 'combat.5': [2, 0, 0] } }, old: ['farming3'] };
  expect(talentsOf(m, levels(8))).toEqual(['combat1', 'combat2', 'farming3']);
  expect(talentsOf(m, levels(4))).toEqual(['combat1', 'farming3']);
  // a plate that one does not have wakes nothing, though it kept its place
  expect(talentsOf(m, levels(1))).toEqual(['farming3']);
});
