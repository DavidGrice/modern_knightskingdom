'use client';
// Where on a character a shot lands.
//
// Ranged combat used to test one 0.55 m sphere parked at chest height, so that a bolt through the skull and a bolt through
// the shin were the same event, and a shot that visibly passed beside a figure still connected. Then it tested a box for
// each part of the figure, measured once as it stood when it had loaded, and moved and turned to the man by hand: the
// wrong way round, so that the boxes of a man walking north faced south, and those of one going north-east stood across
// him. Now the parts themselves are asked, where they are drawn (lib/rig/hitboxes.ts): what one sees is what one hits, in
// the saddle, in the middle of a stride and knocked flat on the grass.
//
// A leaf, and mutable: the boxes come from inside the 3D tree and are read by the combat the store is part of.
import * as THREE from 'three';
import { GRAZE, type HitBox, type HitPart } from '@/lib/rig/hitboxes';
import { entersBox } from '@/lib/segmentBox';
import { exposeDebug } from '@/lib/debugHooks';
import { SADDLE_Y } from '@/lib/horses';

interface Vec { x: number; y: number; z: number }

/** everybody who can be hit, by his owner's id (an enemy's) */
export const hitboxes: Record<string, HitBox[]> = {};

/** What of `id` can be hit: his figure, or the horse under him, in place of the one he had. (They are loaded one by one.) */
export function registerHitbox(id: string, boxes: HitBox[]) {
  const horse = boxes[0]?.part === 'horse';
  hitboxes[id] = [...(hitboxes[id] ?? []).filter(({ part }) => (part === 'horse') !== horse), ...boxes];
}

/** the horse under him is there no more */
export function unregisterHorse(id: string) {
  if (hitboxes[id]) hitboxes[id] = hitboxes[id].filter(({ part }) => part !== 'horse');
}

export function unregisterHitbox(id: string) {
  delete hitboxes[id];
}

/** Where a shot landed matters: a head shot should be worth taking the
 *  harder shot for, and a limb hit should not read the same as a chest hit.
 *  A rider's horse takes some of it for him, and hides him from ahead. */
export const PART_DAMAGE: Record<HitPart, number> = {
  head: 2.0,
  body: 1.0,
  hips: 0.9,
  leftarm: 0.65,
  rightarm: 0.65,
  leftleg: 0.6,
  rightleg: 0.6,
  horse: 0.5,
};

export const PART_LABEL: Record<HitPart, string> = {
  head: 'Head', body: 'Chest', hips: 'Body',
  leftarm: 'Arm', rightarm: 'Arm', leftleg: 'Leg', rightleg: 'Leg', horse: 'Horse',
};

/** what a shot has hit, and where: in the frame of the joint that part of him hangs from, so that whatever sticks there
 *  goes with it from then on */
export interface PartHit {
  part: HitPart;
  joint: THREE.Object3D;
  /** the spot, and the way the shot was going (a unit step) */
  at: THREE.Vector3;
  way: THREE.Vector3;
  /** how far along the shot, 0 to 1 */
  t: number;
}

const intoJoint = new THREE.Matrix4();
const from = new THREE.Vector3();
const way = new THREE.Vector3();
const line = new THREE.Raycaster();
const aside = new THREE.Vector3();
const above = new THREE.Vector3();
const met: THREE.Intersection[] = [];
/** the middle of a shaft, and its four sides */
const LINES = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The first part of the character `id` that a shot straight from `a` to `b` meets, or else all but touches (GRAZE), as he
 *  was last drawn. Null when it passes him by, or his figure has not loaded. */
export function hitTestCharacter(id: string, a: Vec, b: Vec): PartHit | null {
  const near = (hitboxes[id] ?? []).filter(({ joint, box: { min, max } }) => {
    intoJoint.copy(joint.matrixWorld).invert();
    from.copy(a).applyMatrix4(intoJoint);
    way.copy(b).applyMatrix4(intoJoint).sub(from);
    return entersBox(from.x, from.y, from.z, way.x, way.y, way.z, min.x, max.x, min.y, max.y, min.z, max.z) !== null;
  });
  const { origin, direction } = line.ray;
  const long = direction.copy(b).sub(from.copy(a)).length();
  if (!near.length || !long) return null;
  direction.divideScalar(long);
  aside.set(-direction.z, 0, direction.x);
  if (aside.lengthSq() < 1e-9) aside.set(1, 0, 0); // (straight up or down)
  aside.setLength(GRAZE);
  above.crossVectors(aside, direction);
  for (const [u, v] of LINES) {
    origin.copy(a).addScaledVector(aside, u).addScaledVector(above, v);
    line.far = long;
    let first: HitBox | null = null;
    for (const one of near) {
      met.length = 0;
      for (const mesh of one.meshes) mesh.raycast(line, met);
      for (const { distance } of met) if (distance < line.far) [line.far, first] = [distance, one];
    }
    if (!first) continue;
    const { part, joint } = first;
    intoJoint.copy(joint.matrixWorld).invert();
    return {
      part, joint, t: line.far / long,
      at: origin.clone().addScaledVector(direction, line.far).applyMatrix4(intoJoint),
      way: direction.clone().transformDirection(intoJoint),
    };
  }
  return null;
}

/** how tall a man stands (metres) */
export const TALL = 1.8;

/** G-15b · the height a foe's feet are at: up on a wall-walk, the walk's (`postY`); else where his frame last stood him
 *  (enemyAi/frame.ts's stand — home's ground, or a destination's, 13-16 m up the bake at the bands' hideouts) — 0 before
 *  his first frame, as a foe off the walls was always taken to stand. A rider's are his horse's. */
export function standingY(m: { elevated?: boolean; postY?: number; standY?: number }): number {
  return m.elevated ? (m.postY ?? 0) : (m.standY ?? 0);
}

/** Whether a blade in the hand of somebody whose feet are at one height reaches one whose feet are at another: along a wall-walk,
 *  not from the foot of the wall, nor through the floor of a hall. */
export const bladeReaches = (feet: number, theirs: number): boolean => Math.abs(feet - theirs) <= 2;

type Standing = Parameters<typeof standingY>[0];

/** a foe's feet, where they are drawn */
export function feetOf(m: Standing & { x: number; z: number }): Vec {
  return { x: m.x, y: standingY(m), z: m.z };
}

/** the height of the top of a foe's head, his horse and all */
export function headY(e: { mob: Standing; mountAsset?: string }): number {
  return standingY(e.mob) + (e.mountAsset ? SADDLE_Y : 0) + TALL;
}

exposeDebug('__kkhitbox', hitboxes);
