// Where a figure can be hit, and the horse under it: each of its parts, and a box round it, measured off the figure as it was
// put together, so that they fit whatever donor the character is made of.
import * as THREE from 'three';
import { isCloth } from '../cloth';
import { meshesOf } from '../meshesOf';
import { UNIT } from '../scale';
import { JOINTS, type RigBone, type RigJoint } from './joints';

/** what a shot tells apart: the parts of a figure, and whatever of its horse */
export type HitPart = RigJoint | 'horse';

/** A part of a figure that can be hit: what is drawn of it, and the box round that, in the frame of the joint it hangs
 *  from. The joint goes where the part is drawn, so the box is where the part is: on a horse, up on a wall, in the middle
 *  of a stride or flat on the ground. The box is there to tell quickly that a shot goes nowhere near: half the box round a
 *  helmet with a plume is empty air, some of it right before his face. */
export interface HitBox {
  part: HitPart;
  joint: THREE.Object3D;
  box: THREE.Box3;
  meshes: THREE.Mesh[];
}

/** how near a shot has to pass to have hit: a shaft is as thick as a thumb (metres) */
export const GRAZE = 0.04;

interface Figure { group: THREE.Object3D; joints: Readonly<Partial<Record<RigBone, THREE.Object3D>>> }

/** the hit boxes of a figure just put together, before it takes anything in its hands: a halberd is no part of him */
export function measureHitBoxes({ group, joints }: Figure): HitBox[] {
  group.updateWorldMatrix(true, true);
  // the joints hang from one another (joints.ts's HANGS_FROM): each part is measured down to where the next begins, or the
  // hips would be as large as the whole man
  const bones = new Set(Object.values(joints)), parts = new Set(JOINTS.map((part) => joints[part]));
  return JOINTS.flatMap((part) => {
    const joint = joints[part];
    if (!joint) return [];
    const box = new THREE.Box3(), meshes: THREE.Mesh[] = [];
    /** `hinge`: the part's own joint, or the wrist or heel that `o` turns about */
    const measure = (o: THREE.Object3D, hinge: THREE.Object3D) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        meshes.push(mesh);
        mesh.geometry.computeBoundingBox();
        own.copy(mesh.geometry.boundingBox!).applyMatrix4(within(hinge, mesh));
        // (a hand turns at its wrist: it can be anywhere round there)
        if (hinge !== joint) {
          const reach = far.set(Math.max(-own.min.x, own.max.x), Math.max(-own.min.y, own.max.y), Math.max(-own.min.z, own.max.z)).length();
          own.setFromCenterAndSize(middle.setFromMatrixPosition(within(joint, hinge)), far.setScalar(2 * reach));
        }
        box.union(own);
      }
      for (const child of o.children) if (!parts.has(child)) measure(child, bones.has(child) ? child : hinge);
    };
    measure(joint, joint);
    return box.isEmpty() ? [] : [{ part, joint, box: box.expandByScalar(GRAZE), meshes }];
  });
}

/** The hit boxes of a horse, of its parts as lib/propRig.ts has taken it apart: its legs go one by one. (A flag that it
 *  carries is only cloth.) */
export function measureHorse(parts: Readonly<Record<string, THREE.Object3D>>): HitBox[] {
  return Object.values(parts).flatMap((joint) => {
    joint.updateWorldMatrix(true, true);
    const box = new THREE.Box3(), meshes = meshesOf(joint).filter((mesh) => !isCloth(mesh));
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      box.union(own.copy(mesh.geometry.boundingBox!).applyMatrix4(within(joint, mesh)));
    }
    // (its joints are in units of its file)
    return meshes.length ? [{ part: 'horse', joint, box: box.expandByScalar(GRAZE / UNIT), meshes }] : [];
  });
}

/** what takes a point of `o` into the frame of `of` */
const within = (of: THREE.Object3D, o: THREE.Object3D) => into.copy(of.matrixWorld).invert().multiply(o.matrixWorld);
const into = new THREE.Matrix4(), own = new THREE.Box3(), middle = new THREE.Vector3(), far = new THREE.Vector3();
