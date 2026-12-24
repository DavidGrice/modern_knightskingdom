import { expect, it } from 'vitest';
import type { SkillId } from '../types';
import { SKILLS, levelFromXp, nextLevelUp, xpForLevel } from './ranks';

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
