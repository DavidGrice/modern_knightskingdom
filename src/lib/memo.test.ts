import { describe, expect, it, vi } from 'vitest';
import { memoEach, memoFor, memoLast } from './memo';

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

  it('asks again as soon as any one of several things is another, or there are more or fewer of them', () => {
    const put = vi.fn((...of: (number[] | string)[]) => of.length);
    const know = memoLast(put), list = [1];
    know(list, 'open');
    know(list, 'open');
    expect(put).toHaveBeenCalledTimes(1);
    know(list, 'shut');
    know([1], 'shut');
    expect(put).toHaveBeenCalledTimes(3);
    expect([know(list), know(list, 'shut'), know()]).toEqual([1, 2, 0]);
    expect(put).toHaveBeenCalledTimes(6);
  });

  it('each has its own memory', () => {
    const a = memoLast((n: number) => n + 1);
    const b = memoLast((n: number) => n + 2);
    expect([a(1), b(1), a(1)]).toEqual([2, 3, 2]);
  });
});

describe('memoEach', () => {
  it('works out what it is asked about once for each thing, whatever it is asked in between, and an answer of nothing too', () => {
    const look = vi.fn((world: string | null) => (world ? { world } : undefined));
    const know = memoEach(look), one = know('one');
    expect([know('two'), know(null), know('one'), know(null)]).toEqual([{ world: 'two' }, undefined, { world: 'one' }, undefined]);
    expect(know('one')).toBe(one);
    expect(look).toHaveBeenCalledTimes(3);
  });
});

describe('memoFor', () => {
  it('works out what it is asked of a thing once, whatever it is asked in between, and anew for one just like it', () => {
    const look = vi.fn((piece: { x: number }) => (piece.x ? { far: piece.x } : undefined));
    const know = memoFor(look), wall = { x: 3 }, gate = { x: 0 }, first = know(wall);
    expect([know(gate), know(wall), know(gate)]).toEqual([undefined, { far: 3 }, undefined]);
    expect(know(wall)).toBe(first);
    expect(look).toHaveBeenCalledTimes(2);
    expect(know({ x: 4 })).toEqual({ far: 4 });
  });
});
