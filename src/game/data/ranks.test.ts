import { describe, expect, it } from 'vitest';
import type { SkillId } from '../types';
import { nextRank, perkSlotsEarned, rankFromTotalLevel, RANKS, SKILLS, levelFromXp, nextLevelUp, xpForLevel } from './ranks';

const xp = (over: Partial<Record<SkillId, number>> = {}) =>
  ({ ...Object.fromEntries(SKILLS.map((s) => [s.id, 0])), ...over }) as Record<SkillId, number>;

it('the level nearest to come: the skill furthest along to its next, how far, and what is wanting', () => {
  expect(nextLevelUp(xp())).toMatchObject({ level: 1, along: 0, left: xpForLevel(1) });
  // combat is at level 3 with most of the way to 4 behind it; woodcutting has more XP and less of its way
  const from = xpForLevel(3), to = xpForLevel(4);
  const near = nextLevelUp(xp({ combat: from + (to - from) * 0.8, woodcutting: xpForLevel(6) + 10 }));
  expect([near.skill.id, near.level, near.left]).toEqual(['combat', 4, (to - from) * 0.2]);
  expect(near.along).toBeCloseTo(0.8, 9);
});

it('is never full: the XP that fills it is the next level\'s first', () => {
  for (let n = 0; n <= 5000; n += 7) {
    const { skill, level, along, left } = nextLevelUp(xp({ mining: n }));
    expect(along).toBeGreaterThanOrEqual(0);
    expect(along).toBeLessThan(1);
    expect(left).toBeGreaterThan(0);
    if (skill.id === 'mining') expect(levelFromXp(n + left)).toBe(level);
  }
});

describe('the way up through the ranks', () => {
  const ARMS = 'knights_arms', KEEP = 'paladins_keep';

  it.each<[levels: number, quests: string[], captures: number, rank: string]>([
    [0, [], 0, 'Peasant'], [2, [], 0, 'Peasant'], [3, [], 0, 'Laborer'], [8, [], 0, 'Squire'],
    [15, [ARMS], 0, 'Squire'], [16, [], 0, 'Squire'], [16, [ARMS], 0, 'Knight'],
    [28, [ARMS], 0, 'Knight'], [28, [ARMS, KEEP], 0, 'Paladin'],
    [45, [ARMS, KEEP], 0, 'Paladin'], [45, [ARMS, KEEP], 1, 'Marshal'], [44, [ARMS, KEEP], 1, 'Paladin'],
    [60, [KEEP], 1, 'Squire'], // (the deed of a higher rank does not stand in for that of a lower one)
  ])('%i levels with %j done and Cedric taken %i times: %s', (levels, quests, captures, rank) => {
    expect(rankFromTotalLevel(levels, quests, captures).name).toBe(rank);
    // each past the first brings a perk
    expect(perkSlotsEarned(xp({ mining: xpForLevel(levels) }), quests, captures)).toBe(RANKS.findIndex(({ name }) => name === rank));
  });

  it.each<[levels: number, quests: string[], captures: number, rank: string, wants: Partial<NonNullable<ReturnType<typeof nextRank>>>, along: number]>([
    [0, [], 0, 'Laborer', { levels: 3, quest: undefined, capture: false }, 0],
    [2, [], 0, 'Laborer', { levels: 1, quest: undefined, capture: false }, 2 / 3],
    [3, [], 0, 'Squire', { levels: 5 }, 0],
    [12, [], 0, 'Knight', { levels: 4, quest: ARMS, capture: false }, 4 / 9], // (eight levels and a deed)
    [12, [ARMS], 0, 'Knight', { levels: 4, quest: undefined }, 5 / 9],
    [40, [], 0, 'Knight', { levels: 0, quest: ARMS }, 8 / 9],
    [20, [ARMS], 0, 'Paladin', { levels: 8, quest: KEEP }, 4 / 13],
    [45, [ARMS, KEEP], 0, 'Marshal', { levels: 0, quest: undefined, capture: true }, 17 / 18],
    [44, [ARMS, KEEP], 2, 'Marshal', { levels: 1, capture: false }, 17 / 18],
  ])('from %i levels with %j done and Cedric taken %i times the next is %s, and one knows what it asks for', (levels, quests, captures, rank, wants, along) => {
    const next = nextRank(levels, quests, captures)!;
    expect(next.rank.name).toBe(rank);
    expect(next).toMatchObject(wants);
    expect(next.along).toBeCloseTo(along, 9);
  });

  it('is never done before one has got there, and ends at the top', () => {
    for (let levels = 0; levels < 80; levels++) {
      for (const [quests, captures] of [[[], 0], [[ARMS], 0], [[ARMS, KEEP], 0], [[KEEP], 3], [[ARMS, KEEP], 1]] as const) {
        const next = nextRank(levels, [...quests], captures), what = `${levels} levels, ${quests.join()}, ${captures}`;
        expect(next === null, what).toBe(rankFromTotalLevel(levels, [...quests], captures) === RANKS.at(-1));
        if (!next) continue;
        expect(next.along, what).toBeGreaterThanOrEqual(0);
        expect(next.along, what).toBeLessThan(1);
      }
    }
  });
});
