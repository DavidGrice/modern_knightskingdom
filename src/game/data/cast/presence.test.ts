import { describe, expect, it } from 'vitest';
import { NPCS } from './roster';
import { COURT_END, COURT_START, isNpcPresent, isNpcRevealed } from './presence';

// G-12a · who stands where, and when.

const ALL_QUESTS = [...new Set(NPCS.map((n) => n.revealAfterQuest).filter((q): q is string => !!q))];
const DAY = (COURT_START + COURT_END) / 2;
const NIGHT = (COURT_END + 1 + COURT_START) / 2 % 1;

// golden, written and run on the unchanged base (wave 75.2's merge): every NPC's world, and whether he is there to talk
// to by day and by night, with every reveal done and with none. Unchanged by the wave with no challenge under way (the
// tests below it say what Challenge I changes, on purpose, while it runs).
describe('golden: the cast by day and by night', () => {
  it('each NPC in his own world; the King and the Queen hold court by day only', () => {
    const table = NPCS.map((n) => [n.id, n.world ?? null, isNpcPresent(n, ALL_QUESTS, DAY), isNpcPresent(n, ALL_QUESTS, NIGHT)]);
    expect(table).toEqual([
      ['king', 'template-01', true, false],
      ['queen', 'template-01', true, false],
      ['richard', 'template-02', true, true],
      ['john', 'template-01', true, true],
      ['storm', 'template-06', true, true],
      ...table.slice(5).map(([id, world]) => [id, world, true, true]),
    ]);
    expect(table.slice(5).every(([, world]) => world !== 'challenge-1')).toBe(true);
    expect(NPCS.some((n) => n.world?.startsWith('challenge-'))).toBe(false);
  });

  it('the court is not there before its reveal, by day or by night', () => {
    for (const id of ['king', 'queen', 'richard', 'john', 'storm']) {
      const n = NPCS.find((x) => x.id === id)!;
      expect(isNpcRevealed(n, [])).toBe(false);
      expect([isNpcPresent(n, [], DAY), isNpcPresent(n, [], NIGHT)]).toEqual([false, false]);
    }
  });
});
