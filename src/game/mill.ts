// The windmill at home: wheat that is ground there makes more bread, and its sails go by the wind.
import { standsIn } from './standing';
import type { PlacedBuilding, Recipe } from './types';

/** so many loaves more come out of every baking */
export const MORE_LOAVES = 1;
/** how fast the sails go round: in a light wind, and in the worst of a storm (radians a second) */
const BREEZE = 0.45, GALE = 3;

export const hasMill = (buildings: readonly PlacedBuilding[]): boolean => standsIn(buildings, 'windmill');

/** how many of a thing one makes at a time, with what stands at home */
export const yieldOf = ({ output, outputCount }: Recipe, buildings: readonly PlacedBuilding[]): number => (
  outputCount + (output === 'bread' && hasMill(buildings) ? MORE_LOAVES : 0)
);

/** How fast the sails go round while it rains so hard (0 to 1): with the storm that comes with a heavy rain they race. */
export const sailsPace = (rain: number): number => BREEZE + (GALE - BREEZE) * rain * rain;
