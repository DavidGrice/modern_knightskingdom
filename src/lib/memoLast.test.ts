import { describe, expect, it, vi } from 'vitest';
import { memoLast } from './memoLast';

describe('memoLast', () => {
  it('works an answer out once while the list stays the same one, and again when another is put in its place', () => {
    const count = vi.fn((list: readonly number[]) => ({ n: list.length }));
    const size = memoLast(count);
    const list = [1, 2, 3];
    const first = size(list);
    expect(first).toEqual({ n: 3 });
    expect(size(list)).toBe(first); // the same answer, not an equal one
    expect(count).toHaveBeenCalledTimes(1);
    expect(size([...list, 4])).toEqual({ n: 4 });
    expect(count).toHaveBeenCalledTimes(2);
  });

  it('remembers an answer of nothing as well', () => {
    const find = vi.fn((list: readonly number[]) => list.find((n) => n > 9));
    const big = memoLast(find);
    const list = [1, 2, 3];
    expect([big(list), big(list)]).toEqual([undefined, undefined]);
    expect(find).toHaveBeenCalledTimes(1);
  });

  it('each has its own memory', () => {
    const a = memoLast((n: number) => n + 1);
    const b = memoLast((n: number) => n + 2);
    expect([a(1), b(1), a(1)]).toEqual([2, 3, 2]);
  });
});
