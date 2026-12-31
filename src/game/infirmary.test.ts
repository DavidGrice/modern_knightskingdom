// What an infirmary does for whoever is hurt.
import { expect, it } from 'vitest';
import { DOWNED_RECOVER_MS } from './defenders';
import { downedFor, healsBy, infirmaryIn } from './infirmary';
import type { PlacedBuilding } from './types';

const HOUSE: PlacedBuilding = { id: 'i1', type: 'infirmary', x: 0, z: 0, rot: 0, built: 1 };

it('has whoever is knocked down up again in half the time, where it stands and only there', () => {
  expect([downedFor([]), downedFor([HOUSE]), downedFor([{ ...HOUSE, built: 0.5 }])]).toEqual([1, 0.5, 1].map((times) => times * DOWNED_RECOVER_MS));
  const THERE = [{ ...HOUSE, world: 'template-04' }];
  expect([downedFor(THERE), downedFor(THERE, 'template-04'), infirmaryIn(THERE)]).toEqual([DOWNED_RECOVER_MS, DOWNED_RECOVER_MS / 2, false]);
});

it('heals a guard who has nobody to fight: a man of 24 is whole again in a minute, and without one nobody is', () => {
  expect(healsBy([HOUSE], 60)).toBeCloseTo(24, 6);
  expect(healsBy([], 60)).toBe(0);
});
