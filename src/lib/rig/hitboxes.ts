// CLN-29 · where a rigged figure can be hit: each of its parts, and a box round it, measured off the figure as it was put
// together, so that they fit whatever donor the character is made of.
import * as THREE from 'three';
import type { RiggedMinifig } from './assemble';
import { JOINTS, type RigJoint } from './joints';

/** A part of a figure that can be hit: what is drawn of it, and the box round that, in the frame of the joint it hangs
 *  from. The joint goes where the part is drawn, so the box is where the part is: on a horse, up on a wall, in the middle
 *  of a stride or flat on the ground. The box is there to tell quickly that a shot goes nowhere near: half the box round a
 *  helmet with a plume is empty air, some of it right before his face. */
export interface HitBox {
  part: RigJoint;
  joint: THREE.Object3D;
  box: THREE.Box3;
  meshes: THREE.Mesh[];
}

/** how near a shot has to pass to have hit: a shaft is as thick as a thumb (metres) */
export const GRAZE = 0.04;

/** the hit boxes of a figure just put together, before it takes anything in its hands: a halberd is no part of him */
export function measureHitBoxes(rig: Pick<RiggedMinifig, 'group' | 'joints'>): HitBox[] {
  rig.group.updateWorldMatrix(true, true);
  // the joints hang from one another (joints.ts's JOINT_PARENT): each is measured down to where the next begins, or the
  // hips would be as large as the whole man
  const joints = new Set<THREE.Object3D>(Object.values(rig.joints));
  const intoJoint = new THREE.Matrix4(), place = new THREE.Matrix4();
  return JOINTS.flatMap((part) => {
    const joint = rig.joints[part];
    if (!joint) return [];
    const box = new THREE.Box3(), meshes: THREE.Mesh[] = [];
    intoJoint.copy(joint.matrixWorld).invert();
    const measure = (o: THREE.Object3D) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        meshes.push(mesh);
        mesh.geometry.computeBoundingBox();
        box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(place.multiplyMatrices(intoJoint, mesh.matrixWorld)));
      }
      for (const child of o.children) if (!joints.has(child)) measure(child);
    };
    measure(joint);
    return box.isEmpty() ? [] : [{ part, joint, box: box.expandByScalar(GRAZE), meshes }];
  });
}
