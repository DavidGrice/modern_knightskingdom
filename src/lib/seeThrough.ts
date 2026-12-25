// How a piece looks that does not stand there yet, or is about to go: all in one tone, and seen through.
//
// Were it only drawn half transparent, one would see all of its bricks through one another, whatever is at the back and
// inside with the rest. So it is drawn twice over, as one shape (lib/fold.ts's shellOf): the first time nothing is painted,
// and only noted how far off its front is, and the second time that front is. (What is not to be seen through is drawn before
// anything that is, whatever its order: hence the first passes for transparent as well.)
import * as THREE from 'three';

/** what a tone says: that a piece may stand there or may not, that one is to go, and that one is to come */
export const TONES = { free: '#5fe0ff', refused: '#e04434', going: '#ff5a44', planned: '#e8c141' } as const;
export type Tone = keyof typeof TONES;

/** how much of a tone is there without any light, and how much of what is behind it shows through */
const GLOW = 0.35, SHOWS = 0.25;

/** in which order the passes are drawn, after all else that is seen through; and after them what is told about a piece by
 *  something drawn over it */
export const PASS = { front: 1, tone: 2, marks: 3 } as const;

const known = new Map<string, { front: THREE.Material; tone: THREE.Material }>();

/** The materials of its two passes. In the same place as something solid it is seen before that; or if it is `under` that,
 *  not at all. */
export function seeThrough(tone: Tone, under = false): { front: THREE.Material; tone: THREE.Material } {
  const name = `${tone} ${under}`, near = under ? 1 : -1;
  let passes = known.get(name);
  if (!passes) {
    const both = {
      transparent: true, side: THREE.DoubleSide, vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: near, polygonOffsetUnits: near,
    };
    known.set(name, passes = {
      front: new THREE.MeshLambertMaterial({ ...both, colorWrite: false }),
      tone: new THREE.MeshLambertMaterial({
        ...both, color: TONES[tone], emissive: TONES[tone], emissiveIntensity: GLOW, opacity: 1 - SHOWS, depthWrite: false,
      }),
    });
  }
  return passes;
}
