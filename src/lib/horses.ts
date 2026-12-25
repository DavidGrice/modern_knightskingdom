// The original's horses: how large they are, and where whoever rides them sits. Measured on its own files, the seat on its two
// figures who are in the saddle, minifigrichardstrong01 and minifigcedricbull02.
import { UNIT } from './scale';

/** The middle of the saddle in the files of the horses: across and along, in their units. A horse is stood by it
 *  (obj/standUpright.ts), and so its rider stands where it stands. */
export const SADDLES: Readonly<Record<string, readonly [number, number]>> = {
  l7339200: [8, 40],
  l7339211: [16, 40],
  l7339212: [16, 40],
  l7339221: [16, 40],
  l7339231: [12, 40],
  l7339232: [12, 40],
};

/** How much higher somebody is in the saddle than on their feet (metres): a rider's soles are 25.6 units over the ground, and
 *  all of them above that is as it is on foot. */
export const SADDLE_Y = 25.6 * UNIT;

/** How far a horse's nose is ahead of its rider (metres): whoever fights from the saddle has all of its neck between them
 *  and their mark. */
export const NOSE = (40 - 1.5) * UNIT;
/** ...and its tail behind them: as near as it can draw something. */
export const TAIL = (73 - 40) * UNIT;

/** How near a rider comes to strike a blow (metres): over his horse's head. */
export const RIDERS_REACH = NOSE + 1.3;
