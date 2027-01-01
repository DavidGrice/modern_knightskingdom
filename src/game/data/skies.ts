import { WORLD_DESTINATION_BY_ID } from './worlds';

/** The skies of the original game (`public/assets/sky/<id>/{right,left,top,front,back}.png`, laid there by
 *  prepare-assets.mjs), measured off their pictures, heights as a share of the picture's from its bottom:
 *  - `horizonV`: where the painted land ends and the sky begins, near the lowest of its hills;
 *  - `peaksV`: how high the highest of them reaches ('mountains' are meant to stand over the player);
 *  - `horizon`: the colour of the sky just over them, which what is far off fades into (DayNight.tsx's haze). */
export const SKIES = {
  grass: { horizonV: 0.235, peaksV: 0.34, horizon: '#a8ced2' },
  mountains: { horizonV: 0.20, peaksV: 0.5, horizon: '#75b0c2' },
} as const;
export type SkyId = keyof typeof SKIES;

/** whether there is a sky over a destination, or over home (`null`): not under the ground. (Which one, and in what colors: airs.ts) */
export const hasSkyOver = (destination: string | null): boolean => !destination || WORLD_DESTINATION_BY_ID[destination]?.sky !== null;
