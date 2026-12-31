// The amber that lies at the edge of the water in the morning, a few pieces each day and never in the same places as the day before, and
// what is left to find in the wreck.
import { mulberry32 } from '@/lib/rng';
import { memoLast } from '@/lib/memo';
import type { PlacesMemory } from '../../types';
import { isThere } from '../finds';
import { TIDE } from './plan';

/** how many pieces the sea leaves in a night */
export const PIECES = 5;
/** so many days until something has come loose in the wreck again */
export const WRECK_AGAIN = 7;

/** where they lie on a day: by their numbers in TIDE */
export const left = memoLast((day: number): readonly number[] => {
  const rnd = mulberry32(9000 + day), all = TIDE.map((_, i) => i);
  return Array.from({ length: PIECES }, () => all.splice(Math.floor(rnd() * all.length), 1)[0]);
});
export const amberKey = (nth: number): string => `amber ${nth}`;
/** ...those of them that nobody has picked up yet */
export const amberLeft = (places: Pick<PlacesMemory, 'taken'>, today: number): number[] => left(today).filter((nth) => isThere(amberKey(nth), 1, places, today));
