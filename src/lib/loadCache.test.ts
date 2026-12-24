import { describe, expect, it, vi } from 'vitest';
import { loadedOnce } from './loadCache';

describe('loadedOnce', () => {
  it('loads each thing once, for all who ask while it loads and ever after', async () => {
    const load = vi.fn(async (name: string) => ({ name }));
    const get = loadedOnce(load);
    const [a, again] = await Promise.all([get('a'), get('a')]);
    expect(again).toBe(a);
    expect(await get('a')).toBe(a);
    expect(await get('b')).toEqual({ name: 'b' });
    expect(load.mock.calls).toEqual([['a'], ['b']]);
  });

  it('tells things apart by the key it is given', async () => {
    const load = vi.fn(async ({ x, y }: { x: number; y: number; note?: string }) => x + y);
    const get = loadedOnce(load, ({ x, y }) => `${x}|${y}`);
    expect([await get({ x: 1, y: 2 }), await get({ x: 1, y: 2, note: 'the same' }), await get({ x: 2, y: 2 })]).toEqual([3, 3, 4]);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('a load that failed is told to all who asked for it, and is tried again for the next', async () => {
    let down = true;
    const load = vi.fn(async (name: string) => {
      if (down) throw new Error('no answer');
      return name;
    });
    const get = loadedOnce(load);
    const both = await Promise.allSettled([get('a'), get('a')]);
    expect(both.map(({ status }) => status)).toEqual(['rejected', 'rejected']);
    expect(load).toHaveBeenCalledTimes(1);
    down = false;
    expect(await get('a')).toBe('a');
  });
});
