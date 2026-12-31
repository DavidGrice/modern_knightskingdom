// How some of a figure's limbs are held whatever it plays: in the saddle, as a prisoner, or while the left arm carries
// something. In the animations' own numbers (clips.ts).
import { UNIT } from '../scale';
import type { Turn } from './clips';
import type { RigBone } from './joints';

export type Stance = Readonly<Partial<Record<RigBone, Turn>>>;

const STRAIGHT: Turn = [0, 0, 0];

/** In the saddle the original's riders sit with their legs straight down: a brick horse has room for them. */
export const SEATED: Stance = { leftleg: STRAIGHT, rightleg: STRAIGHT, leftfoot: STRAIGHT, rightfoot: STRAIGHT };

/** On their back in bed, their arms down beside them: at rest they are held out ahead, and would stick up in the air. */
export const ASLEEP: Stance = { ...SEATED, hips: STRAIGHT, body: STRAIGHT, head: STRAIGHT, leftarm: [-10, -66, 15], rightarm: [10, -66, -15] };

/** On a seat they stick out ahead, as every brick figure's do... */
const OUT_AHEAD: Turn = [0, 90, 0];
export const ON_A_SEAT: Stance = { leftleg: OUT_AHEAD, rightleg: OUT_AHEAD, leftfoot: STRAIGHT, rightfoot: STRAIGHT };
/** ...and so the ground that a figure would stand on is this far under the seat (metres) */
export const UNDER_THE_SEAT = 8 * UNIT;

/** A crossbowman's at the battlements: his arms as while he takes aim, and his crossbow level, out over the stone. At rest it
 *  hangs with its nose down, and would stick through what is before him. */
export const AT_THE_READY: Stance = { rightarm: [-4, -3, -16], righthand: [0, 0, 15], leftarm: [-22, -72, 39] };

/** A rider's with a lance: under his right arm as the original's own two riders have it, and from there a little across the neck of
 *  his horse to its left, where the other one comes. */
export const COUCHED: Stance = { ...SEATED, rightarm: [-8, -31.5, -12.4], righthand: [0, 0, 90] };

/** a prisoner's: both arms up before him, his hands empty */
export const HANDS_UP: Stance = { leftarm: [-10, 70, 15], rightarm: [10, 70, -15] };

/** ...and of one whose hands are bound: they are held together before them, and the rope goes round both (components/encounters/Roads.tsx) */
export const BOUND: Stance = { leftarm: [30, -5, 0], rightarm: [-30, -5, 0] };

/** What the left arm carries, and how: out before him, as the original's own men stand who have a shield. The ring of the
 *  hand is turned to what is to go through it: the grip of a bow and of the King's shield stands upright, that of the Bull's
 *  shield lies level. */
export interface Burden {
  arm: Turn;
  hand: Turn;
  /** the animations made for somebody who carries such a thing: in those the arm does as they say */
  known: RegExp;
  /** how much further round the hand is there than in the animation, to the grip (degrees) */
  round: number;
}
const OUT: Turn = [0, 0, 10];
export const BURDENS = {
  bow: { arm: OUT, hand: [0, 0, -10], known: /longbow/, round: 0 },
  lion: { arm: OUT, hand: [0, 0, -10], known: /shield/, round: 90 },
  /** (no animation was made for somebody with a light in that hand) */
  torch: { arm: OUT, hand: [0, 0, -10], known: /(?!)/, round: 0 },
  bull: { arm: OUT, hand: [0, 0, -100], known: /shield/, round: 0 },
} as const satisfies Record<string, Burden>;
