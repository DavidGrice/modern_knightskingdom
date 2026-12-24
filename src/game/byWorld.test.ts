import { describe, expect, it } from 'vitest';
import { byWorld } from './byWorld';

interface Thing { id: number; world?: string | null }
const ids = (things: readonly Thing[]) => things.map((t) => t.id);

describe('a list, one world at a time', () => {
  it("is each world's own, in the list's order; without a world, or with none, is at home", () => {
    const thingsIn = byWorld<Thing>();
    const list: Thing[] = [{ id: 1, world: 'b' }, { id: 2 }, { id: 3, world: 'a' }, { id: 4, world: null }, { id: 5, world: 'b' }, { id: 6, world: undefined }];
    expect(ids(thingsIn(list, 'b'))).toEqual([1, 5]);
    expect(ids(thingsIn(list, 'a'))).toEqual([3]);
    expect(ids(thingsIn(list, null))).toEqual([2, 4, 6]);
    expect(ids(thingsIn(list, undefined))).toEqual([2, 4, 6]);
    expect(ids(thingsIn(list, 'nowhere'))).toEqual([]);
  });

  it('is sorted out once for each list, and once more for the next', () => {
    const thingsIn = byWorld<Thing>();
    let read = 0;
    const counted = (id: number, world: string): Thing => ({ id, get world() { read++; return world; } });
    const list = [counted(1, 'a'), counted(2, 'b')];
    const first = thingsIn(list, 'a');
    // a component that asks with this in its store's selector is drawn again only when the answer is another one
    expect([thingsIn(list, 'a') === first, thingsIn(list, 'b').length, read]).toEqual([true, 1, 2]);
    expect(thingsIn(list, 'c')).toBe(thingsIn([], 'a'));
    const next = [...list, counted(3, 'a')];
    expect([ids(thingsIn(next, 'a')), read]).toEqual([[1, 3], 5]);
  });

  it('asked of two lists of two kinds, keeps them apart', () => {
    const thingsIn = byWorld<Thing>(), othersIn = byWorld<Thing>();
    const things = [{ id: 1, world: 'a' }], others = [{ id: 2, world: 'a' }];
    const first = thingsIn(things, 'a');
    expect(ids(othersIn(others, 'a'))).toEqual([2]);
    expect(thingsIn(things, 'a')).toBe(first);
  });
});
