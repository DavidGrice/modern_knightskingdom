'use client';
// What the crystals of the Jewel Deeps and the jewels cut from them are of. They are the original's own slopes, bricks and
// jewels, lit from within, so that one finds them in the dark, and they mirror what its jewels do (lib/glass.ts).
import * as THREE from 'three';
import { mirrorSurroundings, STREAK } from '@/lib/polish';
import type { Look } from '../world/InstancedProps';

/** It shines in the colour that each of them has of its own, and no two of its sides are as bright. */
class CrystalMaterial extends THREE.MeshStandardMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    mirrorSurroundings(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
${STREAK}
	float side = 0.5 + 0.5 * sin( dot( inverseTransformDirection( normal, viewMatrix ), vec3( 5.3, 3.7, 7.9 ) ) );
	totalEmissiveRadiance *= vColor.rgb * ( 0.3 + 0.8 * side + 0.35 * streak * streak );`);
  }
}

/** how much light they give of their own: in the open, and under the ground */
const GLOW = { day: 0.2, dark: 0.5 };
const MADE_OF = new CrystalMaterial({ emissive: 'white', emissiveIntensity: GLOW.day, roughness: 0.18, metalness: 0, flatShading: true, transparent: true, opacity: 0.88, side: THREE.DoubleSide });

/** (Nearly solid as they are, they come before all that is seen through and says nothing of how near it is, as glass does: or
 *  they were drawn over what lies before them.) */
export const CRYSTAL: Look = { material: MADE_OF, renderOrder: -1 };

/** `under`: how far whoever looks is under the ground (worldEnv.under) */
export function glowing(under: number): void {
  MADE_OF.emissiveIntensity = THREE.MathUtils.lerp(GLOW.day, GLOW.dark, under);
}
