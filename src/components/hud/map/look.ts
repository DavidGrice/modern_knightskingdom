// Where one looks on the large map, and how near: the rules of it, without a page. North is always up on it, so a look is the place in
// its middle and how many dots of the screen are a metre there.
import type { Box } from '@/lib/land';
import { clamp } from '@/lib/math';

export interface Look { readonly x: number; readonly z: number; readonly dots: number }

/** What it is looked at on: a sheet so wide and high (dots), so many of them to a pixel of the page. And all of the land there is. */
export interface Table { readonly wide: number; readonly high: number; readonly pixel: number; readonly land: Box }

/** a place on the sheet, from its middle (dots) */
export interface Spot { readonly left: number; readonly top: number }
const MIDDLE: Spot = { left: 0, top: 0 };

/** one step nearer everything is so many times as large */
const STEP = 1.6;
/** So near one can look at the most, or a little nearer: a hut is as wide as a thumb there. And so near it is opened at the least, if
 *  one cannot see all of the land as near as that: what there is lies in the middle of it, and mountains round that. (Pixels to a metre.) */
const NEAREST = 7, OPENED = 1.5;

/** The steps by which one gets nearer, from all of the land at once on: how many dots are a metre at each. `whole` says how many
 *  they will be that come nearest to so many (squares.ts). */
export function stepsOn({ wide, high, pixel, land }: Table, whole: (dots: number) => number): number[] {
  const all = Math.min(wide / (land.maxX - land.minX), high / (land.maxZ - land.minZ)), steps = [whole(all)];
  for (let dots = all; dots < NEAREST * pixel; steps.push(whole(dots))) dots *= STEP;
  return steps;
}

/** the step it is opened at */
export const firstOf = (steps: readonly number[], { pixel }: Table): number => {
  const first = steps.findIndex((dots) => dots >= OPENED * pixel);
  return first < 0 ? steps.length - 1 : first;
};

/** the step that comes nearest to this */
export const stepBy = (steps: readonly number[], dots: number): number => {
  const off = steps.map((step) => Math.abs(Math.log(step / dots)));
  return off.indexOf(Math.min(...off));
};

/** the middle of a sheet that shows `long` metres of a land that goes from `from` to `to`: it does not go past an end of that, and all
 *  of it stands in the middle if there is room for it */
const held = (at: number, long: number, from: number, to: number): number => (
  to - from <= long ? (from + to) / 2 : clamp(at, from + long / 2, to - long / 2)
);
/** ...and so a look that does not go past the edges of the land */
export function within({ x, z, dots }: Look, { wide, high, land }: Table): Look {
  return { x: held(x, wide / dots, land.minX, land.maxX), z: held(z, high / dots, land.minZ, land.maxZ), dots };
}

/** the look with the sheet under it moved so far (dots), as a hand does that has taken hold of it */
export const moved = ({ x, z, dots }: Look, { left, top }: Spot): Look => ({ x: x - left / dots, z: z - top / dots, dots });

/** The look as near as `dots`, with whatever is at this place of the sheet staying there. */
export const nearer = ({ x, z, dots: from }: Look, dots: number, { left, top }: Spot = MIDDLE): Look => (
  { x: x + left / from - left / dots, z: z + top / from - top / dots, dots }
);

/** The look on the way from one to another, `share` of it done (0 to 1): a place that is at the same spot of the sheet on both stays
 *  there all the way. */
export function between(from: Look, to: Look, share: number): Look {
  if (share >= 1) return to;
  const dots = from.dots * (to.dots / from.dots) ** share;
  const done = from.dots === to.dots ? share : (1 / dots - 1 / from.dots) / (1 / to.dots - 1 / from.dots);
  return { x: from.x + (to.x - from.x) * done, z: from.z + (to.z - from.z) * done, dots };
}
