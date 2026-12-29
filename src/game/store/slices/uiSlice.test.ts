import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGameStore } from '../gameStore';

const told = () => useGameStore.getState().notifications.map(({ text }) => text);

beforeEach(() => { vi.useFakeTimers(); useGameStore.setState({ notifications: [] }); });
afterEach(() => { vi.useRealTimers(); });

it('a long notice stays for as long as it takes to read, after a short one has gone', () => {
  const short = 'You step down.', long = 'Your stores have no room for more Wood Logs. Build a Stockpile or a Storehouse, or use some up.';
  const { notify } = useGameStore.getState();
  notify(short);
  notify(long);
  vi.advanceTimersByTime(4300);
  expect(told()).toEqual([long]);
  vi.advanceTimersByTime(long.length * 60 - 4300);
  expect(told()).toEqual([]);
});
