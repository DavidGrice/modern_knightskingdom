import { expect, it } from 'vitest';
import { crackleAt } from './Crackle';

it('a fire is heard in full beside it, fainter with each step, and not at all from across the yard', () => {
  expect([crackleAt(0, 3), crackleAt(3, 3), crackleAt(6, 3)]).toEqual([1, 1, 0.5]);
  const walk = Array.from({ length: 40 }, (_, d) => crackleAt(d, 4));
  expect(walk.every((v, i) => i === 0 || v <= walk[i - 1])).toBe(true);
  expect([crackleAt(27.9, 4) > 0, crackleAt(28, 4), crackleAt(500, 4)]).toEqual([true, 0, 0]);
});
