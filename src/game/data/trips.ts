// How long a villager's trip takes: out to the work, the work, and home with the load. One answer for the tick that
// pays him for it, his walk in the world, the pace the AI gives him and the Roster's percentage, which each used to
// reckon it their own way.
import type { Gifts } from '../mosaic/gifts';
import { FED_TRIPS, isFed } from '../supper';
import type { Villager } from '../types';
import { tripSpeedMult } from './attributes';
import { tripTraitMult } from './companionTraits';
import { PERK_FX } from './effects';
import { JOB_BY_ID } from './villagers';

/** what the player has to do with it: the store, or as much of it */
export interface Lord { perks: readonly string[]; gifts: Pick<Gifts, 'tripTimes'> }

/** how much longer (or shorter) his trips are than his trade's: his diligence and his hand at it, a Swift trait, a supper
 *  from the player's stores, the player's Hermit's bargain, and the floor of the player's great hall */
export function tripTimes(v: Villager, { perks, gifts }: Lord): number {
  return tripSpeedMult(v) * tripTraitMult(v) * (isFed(v) ? FED_TRIPS : 1)
    * (perks.includes('hermit') ? PERK_FX.hermit.villagerTripTimes : 1) * gifts.tripTimes;
}

/** seconds of play a whole trip takes him; 0 in a trade that brings nothing home (a guard's, a builder's) */
export const tripSeconds = (v: Villager, lord: Lord): number => JOB_BY_ID[v.job].tripSeconds * tripTimes(v, lord);

/** how far along the trip he is, 0 to 1, with `left` seconds of it to go (absent: he has not set out) */
export function tripDone(v: Villager, lord: Lord, left: number | undefined): number {
  const whole = tripSeconds(v, lord);
  return whole > 0 ? Math.max(0, Math.min(1, 1 - (left ?? whole) / whole)) : 0;
}
