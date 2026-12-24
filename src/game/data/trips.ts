// How long a villager's trip takes: out to the work, the work, and home with the load. One answer for the tick that
// pays him for it, his walk in the world, the pace the AI gives him and the Roster's percentage, which each used to
// reckon it their own way.
import type { Villager } from '../types';
import { tripSpeedMult } from './attributes';
import { tripTraitMult } from './companionTraits';
import { PERK_FX } from './effects';
import { JOB_BY_ID } from './villagers';

/** how much longer (or shorter) his trips are than his trade's: his diligence and his hand at it, a Swift trait, and
 *  the player's Hermit's bargain */
export function tripTimes(v: Villager, perks: readonly string[]): number {
  return tripSpeedMult(v) * tripTraitMult(v) * (perks.includes('hermit') ? PERK_FX.hermit.villagerTripTimes : 1);
}

/** seconds of play a whole trip takes him; 0 in a trade that brings nothing home (a guard's, a builder's) */
export const tripSeconds = (v: Villager, perks: readonly string[]): number => JOB_BY_ID[v.job].tripSeconds * tripTimes(v, perks);

/** how far along the trip he is, 0 to 1, with `left` seconds of it to go (absent: he has not set out) */
export function tripDone(v: Villager, perks: readonly string[], left: number | undefined): number {
  const whole = tripSeconds(v, perks);
  return whole > 0 ? Math.max(0, Math.min(1, 1 - (left ?? whole) / whole)) : 0;
}
