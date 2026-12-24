// Somebody to shoot at in a test. A shot meets what is drawn of a foe (game/hitbox.ts), and no figure loads on the machine
// that runs the tests: here is one put together of a brick for each part, standing where he would be drawn. And what it
// takes to run a foe's frames without his component (enemyAi/step.ts's stepEnemy).
import * as THREE from 'three';
import type { EnemyData } from '@/game/combat';
import { MOUNT_SEAT_Y } from '@/game/data/enemies';
import type { EnemyFrame } from '@/game/enemyAi/frame';
import { speedOf } from '@/game/enemyAi/movement';
import { figureTurn } from '@/game/facing';
import { feetOf, registerHitbox } from '@/game/hitbox';
import { isHome } from '@/game/types';
import { measureHitBoxes, type RigJoint } from '@/lib/minifigRig';

/** a part of him: where its middle is (metres to his left, up from his feet, and ahead of him), and how far it reaches
 *  from there to every side */
export interface Part { part: RigJoint; at: [left: number, up: number, ahead: number]; half: [x: number, y: number, z: number] }

export const TORSO: Part = { part: 'body', at: [0, 1, 0], half: [0.35, 0.45, 0.25] };

/** Give `id` a figure to be hit: its feet at `feet`, and looking along `yaw`. */
export function standFigure(id: string, feet: { x: number; y: number; z: number }, yaw = 0, parts: Part[] = [TORSO]): THREE.Group {
  const figure = new THREE.Group(), joints = {} as Record<RigJoint, THREE.Group>;
  figure.position.copy(feet);
  figure.rotation.y = figureTurn(yaw);
  for (const { part, at, half: [x, y, z] } of parts) {
    // (seen from both sides, as the real ones are)
    const brick = new THREE.Mesh(new THREE.BoxGeometry(2 * x, 2 * y, 2 * z), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    joints[part] = new THREE.Group().add(brick);
    joints[part].position.set(...at);
    figure.add(joints[part]);
  }
  registerHitbox(id, measureHitBoxes({ group: figure, joints }));
  return figure;
}

/** The same for a foe, where he is now: on the ground, up on a wall, in the saddle. */
export function standFoe(e: EnemyData, parts?: Part[]): THREE.Group {
  const feet = feetOf(e.mob);
  if (e.mountAsset) feet.y += MOUNT_SEAT_Y;
  return standFigure(String(e.id), feet, e.mob.yaw, parts);
}

/** what his component (combat/Enemies.tsx) hands his frame */
export function foeFrame(data: EnemyData): EnemyFrame {
  const f: EnemyFrame = {
    data, group: { current: new THREE.Group() }, rigRef: { current: null }, scatter: { current: null },
    path: { current: { pts: [], i: 0, t: 0, tx: 0, tz: 0 } },
    clip: '', setClip: (clip) => { f.clip = clip; },
    cue: { n: 0, held: false }, setCue: (cue) => { f.cue = cue; },
    pace: { current: { x: data.mob.x, z: data.mob.z, v: -1 } }, setRidePace: () => {}, remove: () => {},
    enemyAtHome: isHome(data), speed: speedOf(data),
  };
  return f;
}
