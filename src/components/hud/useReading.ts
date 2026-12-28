'use client';
import { useReducer, useRef } from 'react';
import { same } from '@/lib/same';
import { useRafPoll } from './useRafPoll';

/** What `read` says, looked up again every so many milliseconds. The component is drawn anew only when that is something else,
 *  told by what is in it (lib/same.ts): `read` may put its answer together afresh each time. */
export function useReading<T>(read: () => T, every = 100): T {
  const [, drawAnew] = useReducer((n: number) => n + 1, 0);
  const now = read();
  const shown = useRef(now);
  shown.current = now;
  useRafPoll(every, () => { if (!same(shown.current, read())) drawAnew(); });
  return now;
}
