import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerMajorEvent, type MajorEvent } from './majorEvents';
import { runSessionResetHooks } from './store/sessionHooks';
import { isSummoned, LOOKS_EVERY, summon } from './summons';

const on = new Set<MajorEvent>();
for (const id of ['siege', 'raid'] as const) registerMajorEvent(id, () => on.has(id));
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { on.clear(); vi.runAllTimers(); vi.useRealTimers(); });

describe('the summons', () => {
  it('is at once for whoever is in no fight, or in one that goes on without them', () => {
    const go = vi.fn();
    summon('rank', go);
    on.add('raid');
    summon('rank', go);
    expect([go.mock.calls.length, isSummoned()]).toEqual([2, false]);
  });

  it('waits for the end of a fight that is lost by leaving it: for the last rank, and for a title too', () => {
    const [knight, paladin, title] = [vi.fn(), vi.fn(), vi.fn()];
    on.add('siege');
    summon('rank', knight);
    summon('title', title);
    summon('rank', paladin);
    vi.advanceTimersByTime(60_000);
    expect([isSummoned(), paladin.mock.calls.length]).toEqual([true, 0]);
    on.clear();
    vi.advanceTimersByTime(LOOKS_EVERY);
    expect([knight, paladin, title].map((f) => f.mock.calls.length)).toEqual([0, 1, 1]);
    expect(isSummoned()).toBe(false);
  });

  it('is forgotten with the game it was for', () => {
    const go = vi.fn();
    on.add('siege');
    summon('rank', go);
    runSessionResetHooks();
    on.clear();
    vi.advanceTimersByTime(60_000);
    expect([go.mock.calls.length, isSummoned()]).toEqual([0, false]);
  });
});
