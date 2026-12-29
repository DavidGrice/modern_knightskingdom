import { describe, expect, it } from 'vitest';
import { FLOORS, FLOOR_IDS, neighborsOn } from './floors';
import { PICTURES, PICTURE_IDS, pouredFrom, pouredIn } from './pictures';
import { ALL_SKILLS, BIT, SKILL_IDS, claspOf, plateOf, type Stone } from './plates';
import { SHIELDS, SHIELD_IDS, ROW } from './shields';

/** a plate as one would draw it: `#` a stone, `*` a jewel */
function drawn(stones: readonly Stone[]): string {
  const wide = Math.max(...stones.map((s) => s.x)) + 1, high = Math.max(...stones.map((s) => s.y)) + 1;
  return Array.from({ length: high }, (_, y) => Array.from({ length: wide }, (_, x) => {
    const stone = stones.find((s) => s.x === x && s.y === y);
    return !stone ? '.' : stone.jewel ? '*' : '#';
  }).join('')).join('/');
}

describe('plates', () => {
  it('come level by level, each skill beginning at another place of the same row of shapes', () => {
    const dealt = (skill: string) => Array.from({ length: 12 }, (_, i) => drawn(plateOf(`${skill}.${i + 1}`)!.turns[0]));
    expect(dealt('farming')).toEqual(['###', '#*', '##/#.', '###', '#*', '###', '##', '##/*#', '####', '##/#.', '##/*#', '#']);
    expect(dealt('combat')).toEqual(['##', '##/*#', '####', '##/#.', '##/*#', '#', '###', '#*', '##/#.', '###', '#*', '###']);
    expect(new Set(SKILL_IDS.map((skill) => dealt(skill).join())).size).toBe(7);
  });

  it('are 34 stones a skill in twelve levels, with a jewel at each level that opens a talent', () => {
    for (const skill of SKILL_IDS) {
      const plates = Array.from({ length: 12 }, (_, i) => plateOf(`${skill}.${i + 1}`)!);
      expect(plates.flatMap(({ turns }) => turns[0])).toHaveLength(34);
      expect(plates.filter(({ turns }) => turns[0].some((s) => s.jewel)).map(({ level }) => level)).toEqual([2, 5, 8, 11]);
      expect(new Set(plates.map(({ of }) => of))).toEqual(new Set([BIT[skill]]));
    }
  });

  it('turn to the right, a quarter at a time, and stay in their corner', () => {
    expect(plateOf('won.hook')!.turns.map(drawn)).toEqual(['.#/##/#*', '##./*##', '*#/##/#.', '##*/.##']);
    expect(plateOf('farming.3')!.turns.map(drawn)).toEqual(['##/#.', '##/.#', '.#/##', '#./##']);
  });

  it('an emblem belongs to every skill, a clasp to its two', () => {
    expect(plateOf('emblem.lion')).toMatchObject({ kind: 'emblem', name: "The emblem of King Leo's Lion", of: ALL_SKILLS });
    expect(plateOf(claspOf('smithing', 'mining'))).toMatchObject({ id: 'clasp.mining.smithing', name: 'Good ore', of: BIT.mining | BIT.smithing });
    expect(claspOf('mining', 'smithing')).toBe(claspOf('smithing', 'mining'));
  });

  it('there is none by a name that somebody made up', () => {
    for (const id of ['', 'combat', 'combat.0', 'combat.13', 'combat.01', 'combat.1.2', 'combat.1.5', 'won.x', 'won.constructor', 'emblem.toString', 'clasp.combat', 'clasp.smithing.mining', '__proto__', 'constructor.1']) {
      expect(plateOf(id), id).toBeNull();
    }
  });
});

describe('shields', () => {
  it('have their places', () => {
    expect(SHIELD_IDS.map((id) => [id, SHIELDS[id].places.length])).toEqual([['knight', 78], ['kite', 64], ['round', 69], ['builder', 72], ['great', 112]]);
  });

  it('are alike to the left and to the right, and their lines are where one sees them', () => {
    for (const id of SHIELD_IDS) {
      const { places, has, wide, lines } = SHIELDS[id];
      for (const place of places) expect(has[wide - 1 - 2 * (place % ROW) + place], id).toBe(1);
      expect(lines.rows.every((row) => row.length === wide)).toBe(true);
    }
    const many = (id: keyof typeof SHIELDS) => { const { rows, columns, middle, ring, rim } = SHIELDS[id].lines; return [rows, columns, middle, ring, rim].map((line) => line.length); };
    expect(many('knight').slice(0, 2)).toEqual([7, 9]);
    expect(many('kite')[2]).toBe(12);
    expect(many('round')).toEqual([5, 7, 9, 16, 24]);
    expect(many('builder').slice(0, 2)).toEqual([9, 8]);
    expect(many('builder')[4]).toBe(2 * 9 + 2 * 8 - 4);
    expect(many('great').slice(0, 2)).toEqual([8, 9]);
  });
});

describe('floors', () => {
  it('between them every skill lies beside every other exactly once, and each pair has a clasp of its own', () => {
    const pairs = FLOOR_IDS.flatMap((id) => neighborsOn(FLOORS[id]).map(([a, b]) => claspOf(a, b)));
    expect(new Set(pairs).size).toBe(21);
    expect(pairs).toHaveLength(21);
    expect(new Set(pairs.map((id) => plateOf(id)!.name)).size).toBe(21);
  });
});

describe('pictures', () => {
  it('are twenty by twenty, and each of their colors is a part with a name', () => {
    for (const id of PICTURE_IDS) {
      const { places, parts } = PICTURES[id];
      expect(places, id).toHaveLength(400);
      expect(new Set(places), id).toEqual(new Set(Object.keys(parts)));
    }
    expect(PICTURE_IDS.map((id) => PICTURES[id].places.filter((skill) => skill === 'smithing').length)).toEqual([144, 24, 15, 136, 68]);
  });

  it('what is laid in one keeps in a hundred digits', () => {
    expect(pouredFrom(new Set())).toBe('');
    expect(pouredFrom(new Set([0, 5, 399]))).toBe(`84${'0'.repeat(97)}1`);
    const some = new Set(Array.from({ length: 400 }, (_, i) => i).filter((i) => (i * 7) % 11 < 4));
    expect(pouredIn(pouredFrom(some))).toEqual(some);
  });

  it('and whatever else a save holds there reads as less, never as more', () => {
    expect(pouredIn(undefined).size).toBe(0);
    expect(pouredIn('f').size).toBe(4);
    expect(pouredIn('x-f')).toEqual(new Set([8, 9, 10, 11]));
    expect(pouredIn('f'.repeat(500)).size).toBe(400);
  });
});
