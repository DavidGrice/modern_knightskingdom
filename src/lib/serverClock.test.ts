import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hearTime, serverNow } from './serverClock';

const NOON = Date.parse('2027-01-01T12:00:00Z');
const says = (at: number) => ({ headers: new Headers({ date: new Date(at).toUTCString() }) });

beforeEach(() => { vi.useFakeTimers({ now: NOON }); });
afterEach(() => { hearTime(says(Date.now())); vi.useRealTimers(); });

describe("the server's clock", () => {
  it('is gone by where this computer is wrong, and the time goes on from there', () => {
    expect(serverNow()).toBe(NOON);
    hearTime(says(NOON - 3_600_000)); // (an hour fast)
    expect(serverNow()).toBe(NOON - 3_600_000);
    vi.advanceTimersByTime(5000);
    expect(serverNow()).toBe(NOON - 3_595_000);
  });

  it('is not, for the moment that an answer takes, nor without one', () => {
    hearTime(says(NOON - 1000));
    expect(serverNow()).toBe(NOON);
    hearTime(says(NOON + 60_000));
    for (const none of [null, {}, { headers: new Headers() }]) hearTime(none);
    expect(serverNow()).toBe(NOON + 60_000);
  });
});
