'use client';
// What the crystals of the Jewel Deeps and the jewels cut from them are drawn with (lib/crystal.ts). They are the original's own
// slopes, bricks and jewels.
import * as THREE from 'three';
import { CrystalMaterial } from '@/lib/crystal';
import type { Look } from '../world/InstancedProps';

/** how much light they give of their own: in the open, and under the ground */
const GLOW = { day: 0.2, dark: 0.5 };
const MADE_OF = new CrystalMaterial({ emissiveIntensity: GLOW.day, transparent: true, opacity: 0.88 });

/** (Nearly solid as they are, they come before all that is seen through and says nothing of how near it is, as glass does: or
 *  they were drawn over what lies before them.) */
export const CRYSTAL: Look = { material: MADE_OF, renderOrder: -1 };

/** `under`: how far whoever looks is under the ground (worldEnv.under) */
export function glowing(under: number): void {
  MADE_OF.emissiveIntensity = THREE.MathUtils.lerp(GLOW.day, GLOW.dark, under);
}
