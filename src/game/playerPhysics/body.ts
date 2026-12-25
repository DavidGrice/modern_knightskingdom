// How much room the player takes up: for what stops them (collide.ts), holds them up (floor.ts) or is over their head
// (locomotion.ts).
import { EYE_HEIGHT } from '@/game/data/world';
import { SADDLE_Y } from '@/lib/horses';

/** the highest ledge that is climbed without a jump (metres) */
export const STEP_UP = 0.55;
/** what there is of them over their eyes (metres) */
export const CROWN = 0.2;

export interface Frame {
  /** how far they reach to every side */
  r: number;
  /** how tall they are, from the soles of their feet, or of their horse's */
  tall: number;
  /** how high a step they take in their stride */
  step: number;
}
/** On foot they pass wherever two studs and a half are free, as behind the battlements of a corner turret. */
const ON_FOOT: Frame = { r: 0.38, tall: EYE_HEIGHT + CROWN, step: STEP_UP };
/** A horse gets up on a road plate or a low kerb, and on no more. */
const ON_HORSEBACK: Frame = { r: 0.6, tall: ON_FOOT.tall + SADDLE_Y, step: 0.35 };

export const frameOf = (riding: boolean): Frame => (riding ? ON_HORSEBACK : ON_FOOT);
