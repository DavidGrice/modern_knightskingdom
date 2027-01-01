// The chapel. Its bell rings when the day's work is done, and whoever lives where it is heard is a little more content for it
// (contentment.ts). A knight can keep watch in there for a night, as was the custom before a trial of arms: it passes as it does in
// bed, and for the day after it whatever strikes them does them less harm.
import { WORK_END } from './data/villagers';
import type { Landmarks } from './types/save';

/** how much of the harm of a blow is left on the day after a watch */
export const VIGIL = 0.85;
export const vigilTimes = ({ vigil }: Landmarks, day: number): number => (vigil === day ? VIGIL : 1);

/** whether the clock has just come to the hour at which the bell rings; it went on by itself, and was not put on by a night in bed */
export const bellRings = (before: number, now: number): boolean => before < WORK_END && now >= WORK_END && now - before < 0.02;
