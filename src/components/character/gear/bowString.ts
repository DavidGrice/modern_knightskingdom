// The string of a longbow, in the frame of the hand that holds the bow (the ring of its fingers; the arrow flies along x).
import { UNIT } from '@/lib/scale';

/** where the arrow sits on the string in the original's model, in which the bow is a little drawn */
export const NOCK = -12 * UNIT;
/** with the string straight between the ends of the bow, and with the bow fully drawn */
const STRAIGHT = -7 * UNIT, FULL = -21 * UNIT;

/** where it sits when the bow is drawn so far, 0 to 1 */
export const nockAt = (drawn: number): number => STRAIGHT + (FULL - STRAIGHT) * drawn;

/** where its tip is then, and how high over the hand it lies */
export const ARROW_TIP = 12 * UNIT;
export const ARROW_OVER = 4 * UNIT;
