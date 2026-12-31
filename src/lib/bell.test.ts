// The sound of the bell, as numbers: that it rings and dies away, and never clips or clicks.
import { expect, it } from 'vitest';
import { BELL_LASTS, bellWave } from './bell';

const RATE = 8000;
it('is struck a few times, is never too loud, and has all but died away at its end', () => {
  const wave = bellWave(RATE), loud = (from: number, to: number) => wave.slice(from * RATE, to * RATE).reduce((so, v) => Math.max(so, Math.abs(v)), 0);
  expect(wave.length).toBe(Math.ceil(BELL_LASTS * RATE));
  expect(loud(0, BELL_LASTS)).toBeCloseTo(1, 6);
  expect(Math.abs(wave[0])).toBeLessThan(1e-6);
  // (every stroke is louder than what is left of the last)
  for (const stroke of [1, 2, 3, 4]) expect(loud(stroke * 1.9, stroke * 1.9 + 0.3)).toBeGreaterThan(1.3 * loud(stroke * 1.9 - 0.3, stroke * 1.9));
  expect(loud(BELL_LASTS - 0.3, BELL_LASTS)).toBeLessThan(0.02);
});
