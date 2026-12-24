import { describe, expect, it } from 'vitest';
import { MAX_FAILED, noteFailed, noteSignedIn, tooManyFailed } from './attempts';

const MIN = 60_000;

describe('wrong passwords', () => {
  it('ten in ten minutes, and the rest of the ten must pass', () => {
    for (let i = 0; i < MAX_FAILED; i++) {
      expect(tooManyFailed('a', i * 1000)).toBe(false);
      noteFailed('a', i * 1000);
    }
    expect(tooManyFailed('a', 9 * MIN)).toBe(true);
    expect(tooManyFailed('b', 9 * MIN)).toBe(false); // another name, or another address
    expect(tooManyFailed('a', 10 * MIN)).toBe(false);
    noteFailed('a', 10 * MIN);
    expect(tooManyFailed('a', 10 * MIN)).toBe(false); // counted afresh
  });

  it('are forgotten once the right one is given', () => {
    for (let i = 0; i < MAX_FAILED; i++) noteFailed('c', 0);
    noteSignedIn('c');
    expect(tooManyFailed('c', 0)).toBe(false);
  });
});
