// The arithmetic of the compass strip (Compass.tsx). A yaw of 0 faces -Z and grows as you turn LEFT, so what lies at a
// greater bearing than you face is to your left, and is drawn left of the middle.
import { wrapAngle } from '@/lib/math';

/** How many radians of heading the strip shows end to end. 270° puts the two flanking cardinals at ~17%/83% instead of
 *  hard against the clipped edges, which is how the mockup reads (W · N · E across the strip). */
export const SPAN = Math.PI * 1.5;

/** the bearing of what lies `dx`, `dz` away */
export const bearingOf = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

export const CARDINALS: [string, number][] = [
  ['N', 0], ['E', -Math.PI / 2], ['S', Math.PI], ['W', Math.PI / 2],
];

/** where a bearing falls across the strip while you face `yaw`: 0 its left end, 1 its right, null when it is behind */
export function stripAt(yaw: number, bearing: number): number | null {
  const left = wrapAngle(bearing - yaw);
  return Math.abs(left) > SPAN / 2 ? null : 0.5 - left / SPAN;
}
