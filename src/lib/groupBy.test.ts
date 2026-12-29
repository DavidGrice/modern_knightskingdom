import { expect, it } from 'vitest';
import { groupBy } from './groupBy';

it('puts together what is of one kind, in the order it came in', () => {
  expect([...groupBy([5, 2, 8, 1, 4], (n) => (n % 2 ? 'odd' : 'even'))]).toEqual([['odd', [5, 1]], ['even', [2, 8, 4]]]);
  expect(groupBy([], String).size).toBe(0);
});
