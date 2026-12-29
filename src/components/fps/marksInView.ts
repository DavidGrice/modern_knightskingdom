// Whom the player can see, for them to mark (game/marking.ts).
import * as THREE from 'three';
import { foesIn, type EnemyData } from '@/game/combat';
import { headY, standingY } from '@/game/hitbox';
import { markable } from '@/game/marking';
import { aimState } from '@/game/targeting';
import { hidden } from './aimReadout';

/** how far off one can mark somebody (metres), and how many at once: the nearest */
const REACH = 70, MOST = 12;
/** nobody need be right under the crosshair to be the one looked at: so far off it at most (radians) */
const LOOKED_AT = THREE.MathUtils.degToRad(6);

const view = new THREE.Matrix4(), frame = new THREE.Frustum();
const ahead = new THREE.Vector3(), way = new THREE.Vector3();
const body = new THREE.Sphere();

export interface InView { seen: { foe: EnemyData; far: number }[]; focus: EnemyData | null }

/** The foes in `world` whom the camera has before it and nothing hides, the nearest first; and the one of them who is under
 *  the crosshair, or else the nearest to it. */
export function foesInView(camera: THREE.Camera, world: string | null): InView {
  camera.updateMatrixWorld();
  frame.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  camera.getWorldDirection(ahead);
  const eye = camera.position, aimedAt = aimState.target?.key;
  let focus: EnemyData | null = null, off = LOOKED_AT;
  const seen: InView['seen'] = [];
  for (const foe of foesIn(world)) {
    if (!markable(foe)) continue;
    const feet = standingY(foe.mob), top = headY(foe);
    body.center.set(foe.mob.x, (feet + top) / 2, foe.mob.z);
    body.radius = (top - feet) / 2;
    const far = way.subVectors(body.center, eye).length();
    if (far > REACH || !frame.intersectsSphere(body)) continue;
    // whoever looks over a wall is seen as well as whoever stands before it
    const sees = [body.center.y, top - 0.2].some((y) => {
      const d = way.set(foe.mob.x, y, foe.mob.z).sub(eye).length();
      return !hidden(d, eye, way.divideScalar(d || 1), world);
    });
    if (!sees) continue;
    seen.push({ foe, far });
    const aside = aimedAt === `enemy:${foe.id}` ? -1 : way.subVectors(body.center, eye).angleTo(ahead);
    if (aside < off) [focus, off] = [foe, aside];
  }
  seen.sort((a, b) => Number(b.foe === focus) - Number(a.foe === focus) || a.far - b.far);
  return { seen: seen.slice(0, MOST), focus };
}
