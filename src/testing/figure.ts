// Somebody for a test: no figure of the original loads on the machine that runs the tests.
//
// To shoot at: a shot meets what is drawn of a foe (game/hitbox.ts), and here is one put together of a brick for each part,
// standing where he would be drawn. To arm, to dress or to move: the joints and hands of a figure, with nothing drawn of it.
// And what it takes to run a foe's frames without his component (enemyAi/step.ts's stepEnemy).
import * as THREE from 'three';
import type { EnemyData } from '@/game/combat';
import { newRoute, type EnemyFrame } from '@/game/enemyAi/frame';
import { speedOf } from '@/game/enemyAi/movement';
import { figureTurn } from '@/game/facing';
import { feetOf, registerHitbox } from '@/game/hitbox';
import { isHome } from '@/game/types';
import { SADDLE_Y } from '@/lib/horses';
import { measureHitBoxes, measureHorse, type RigJoint, type RiggedMinifig } from '@/lib/minifigRig';
import { skeleton } from '@/lib/rig/assemble';
import type { Clip } from '@/lib/rig/clips';
import { jointsOf } from '@/lib/rig/figures';
import figures from '@/lib/rig/figures.generated.json';
import { BONES } from '@/lib/rig/joints';
import { MinifigAnimator } from '@/lib/rig/MinifigAnimator';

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

/** The same for a foe, where he is now: on the ground, up on a wall, in the saddle of a horse that is all trunk. */
export function standFoe(e: EnemyData, parts?: Part[]): THREE.Group {
  const feet = feetOf(e.mob);
  if (e.mountAsset) {
    const horse = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 3.1).translate(0, 1.43, 0.12)));
    horse.position.copy(feet);
    horse.rotation.y = figureTurn(e.mob.yaw);
    registerHitbox(String(e.id), measureHorse({ body: horse }));
    feet.y += SADDLE_Y;
  }
  return standFigure(String(e.id), feet, e.mob.yaw, parts);
}

/** an animation in which every limb stays straight and at its joint */
export const still = (): Clip => ({
  frames: 1, bones: Object.fromEntries(BONES.map((bone) => [bone, { turns: new Float32Array([0, 0, 0, 1]), moves: null }])) as Clip['bones'],
});

/** A figure with nothing drawn of it: joints and hands as the original's men have them, and what moves it. It stands
 *  straight until it is told to play something. */
export function bareRig(): RiggedMinifig {
  const rig = skeleton(jointsOf(figures.minifigrichardstrong03));
  return { ...rig, animator: new MinifigAnimator(rig.joints, still()) };
}

/** what his component (combat/Enemies.tsx) hands his frame */
export function foeFrame(data: EnemyData): EnemyFrame {
  const f: EnemyFrame = {
    data, group: { current: new THREE.Group() }, rigRef: { current: null }, scatter: { current: null },
    path: { current: newRoute(data) },
    clip: '', setClip: (clip) => { f.clip = clip; },
    cue: { n: 0, held: false }, setCue: (cue) => { f.cue = cue; },
    pace: { current: { x: data.mob.x, z: data.mob.z, v: -1 } }, setRidePace: () => {}, remove: () => {},
    enemyAtHome: isHome(data), speed: speedOf(data),
  };
  return f;
}
