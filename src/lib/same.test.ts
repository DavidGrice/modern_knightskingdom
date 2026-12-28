import { describe, expect, it } from 'vitest';
import { same } from './same';

describe('same', () => {
  it('compares what is in lists and records, however deep, and not which list or record it is', () => {
    expect(same({ steps: [{ words: 'wood', share: 0.5 }], done: null }, { done: null, steps: [{ words: 'wood', share: 0.5 }] })).toBe(true);
    expect(same([1, [2, 'three']], [1, [2, 'three']])).toBe(true);
    expect([same(NaN, NaN), same('a', 'a'), same(null, null), same(undefined, undefined)]).toEqual([true, true, true, true]);
  });

  it('tells apart what differs, at any depth, and what one of them has not got', () => {
    const differ: [unknown, unknown][] = [
      [1, 2], ['1', 1], [null, undefined], [null, {}], [{}, null], [0, null], [[], {}], [{}, []],
      [{ a: [{ b: 1 }] }, { a: [{ b: 2 }] }], [[1, 2], [1]], [[1], [1, 2]], [{ a: 1 }, { a: 1, b: 2 }], [{ a: undefined }, { b: undefined }],
      [() => 1, () => 1],
    ];
    expect(differ.filter(([a, b]) => same(a, b))).toEqual([]);
  });
});
