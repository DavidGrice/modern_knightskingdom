import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadedOnce } from './loadCache';
import { AGAIN_AFTER, persist } from './persist';

const refused = (status: number) => Object.assign(new Error(String(status)), { response: { status } });
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a download', () => {
  it('that is lost on the way is asked for again, and comes', async () => {
    const ask = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockRejectedValueOnce(refused(503)).mockResolvedValue('a cart');
    const cart = persist(ask);
    for (const wait of AGAIN_AFTER) await vi.advanceTimersByTimeAsync(wait);
    expect([await cart, ask.mock.calls.length]).toEqual(['a cart', 3]);
  });

  it('that is not there is asked for once', async () => {
    const ask = vi.fn(async () => { throw refused(404); });
    await expect(persist(ask)).rejects.toThrow('404');
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('that stays away is missing only until somebody wants it again', async () => {
    let isUp = false;
    const load = loadedOnce((what: string) => persist(async () => { if (!isUp) throw new TypeError('Failed to fetch'); return what; }));
    const first = load('dragon').catch(() => null);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await first).toBeNull();
    isUp = true;
    expect(await load('dragon')).toBe('dragon');
  });

  it('such as the chart of what moves on carts and horses: without it nothing would, for the rest of the game', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
    const { loadPartRoles, partRolesFor } = await import('./rigParts');
    const first = loadPartRoles().catch(() => null);
    await vi.advanceTimersByTimeAsync(3000);
    await first;
    expect(partRolesFor('l7339200')).toBeNull();
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ l7339200: { parts: { '042_shape15': 'tail' } } })));
    await loadPartRoles();
    expect(partRolesFor('l7339200')).toEqual({ '042_shape15': 'tail' });
  });
});
