'use client';
// The lanterns of the harbor, which are lit as it gets dark, and the lamp of its lighthouse, whose light goes round.
import { worldEnv } from '@/game/env';
import { LAMP, LANTERNS } from '@/game/wilds/harbor/plan';
import Glows, { type Glow } from './Glows';

/** how many times as fast as the others the first of them is lit, so that they do not all come on at once; and how long the lamp takes to
 *  go round once (seconds) */
const UNEVEN = 1.6, ROUND = 7;
const ALL: readonly Glow[] = [...LANTERNS.map((at) => ({ ...at, r: 2.4, colour: '#ffb84d' })), { ...LAMP, r: 9, colour: '#fff0c4' }];

export default function HarborLights() {
  return (
    <Glows of={ALL} now={(nth, out, seconds) => {
      const dark = worldEnv.night;
      if (nth < LANTERNS.length) out.w = Math.max(0, Math.min(1, (dark - 0.12) * 3 * (1 + (UNEVEN * ((nth * 7) % LANTERNS.length)) / LANTERNS.length))) * (0.8 + 0.08 * Math.sin(seconds * 7 + nth * 2.3));
      // (seen from anywhere, it is brightest as it looks one's way)
      else out.w = Math.min(1, dark * 2) * (0.25 + 0.75 * Math.max(0, Math.cos((seconds / ROUND) * 2 * Math.PI)) ** 10);
    }} />
  );
}
