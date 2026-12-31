import { afterEach, beforeEach, expect, it } from 'vitest';
import { gameClock } from './clock';
import { FLASH_LIGHTS } from './data/lights';
import { flash, flashesIn, flashLight, LASTS, MOST_FLASHES, type FlashKind } from './flashes';
import { runSessionResetHooks } from './store/sessionHooks';

const HERE = { x: 1, y: 2, z: 3 }, KINDS = Object.keys(LASTS) as FlashKind[];
beforeEach(() => runSessionResetHooks());
afterEach(() => runSessionResetHooks());

it('is there at once and gone within the second, in its own world only', () => {
  flash('charge', HERE, null);
  const [one] = flashesIn(null, 'charge');
  expect([one, flashLight(one), flashesIn('template-01', 'charge'), flashesIn(null, 'burst')]).toMatchObject([HERE, 1, [], []]);
  gameClock.advance(0.35);
  expect(flashLight(one)).toBeCloseTo(0.25, 6);
  gameClock.advance(0.4);
  expect([flashLight(one), flashesIn(null, 'charge').length]).toEqual([0, 1]); // (its smoke is still there)
  gameClock.advance(4);
  expect(flashesIn(null, 'charge')).toEqual([]);
});

// Three flashes in a second are what is held to be safe for people with photosensitive epilepsy.
it('there are never more than three bright ones in a second, however much goes off', () => {
  const bright: number[] = [];
  for (let frame = 0; frame < 300; frame++) {
    flash(KINDS[frame % KINDS.length], HERE, null);
    for (const one of KINDS.flatMap((kind) => flashesIn(null, kind))) if (one.strength === 1 && !bright.includes(one.at)) bright.push(one.at);
    gameClock.advance(1 / 60);
  }
  expect(bright.length).toBeGreaterThan(8);
  for (const at of bright) expect(bright.filter((other) => other >= at && other < at + 1000).length).toBeLessThanOrEqual(3);
});

it('there are few at once, and the oldest makes room', () => {
  for (let x = 0; x < 5; x++) { flash('burst', { ...HERE, x }, null); gameClock.advance(0.05); }
  expect(flashesIn(null, 'burst').map(({ x }) => x)).toEqual([3, 4]);
  expect(MOST_FLASHES).toBe(2);
});

it('none throws shadows, and each is a flash to the lights as well', () => {
  for (const light of Object.values(FLASH_LIGHTS)) expect([light.shadows, light.sudden]).toEqual([false, true]);
});
