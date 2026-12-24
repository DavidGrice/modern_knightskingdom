// Wrong passwords, counted in memory per player name and address: ten in ten minutes, and the rest of the ten minutes
// must pass before that address may try that name again. It slows down guessing without locking anyone else out.
const WINDOW_MS = 10 * 60_000;
export const MAX_FAILED = 10;
/** past this many names at once the stale ones are dropped: a flood of made-up names must not fill the memory */
const MAX_KEPT = 10_000;

const failed = new Map<string, { count: number; until: number }>();

export function tooManyFailed(key: string, now = Date.now()): boolean {
  const f = failed.get(key);
  return f !== undefined && now < f.until && f.count >= MAX_FAILED;
}

export function noteFailed(key: string, now = Date.now()) {
  const f = failed.get(key);
  if (f && now < f.until) {
    f.count++;
    return;
  }
  if (failed.size >= MAX_KEPT) for (const [k, v] of failed) if (now >= v.until) failed.delete(k);
  if (failed.size >= MAX_KEPT) failed.clear();
  failed.set(key, { count: 1, until: now + WINDOW_MS });
}

export function noteSignedIn(key: string) {
  failed.delete(key);
}
