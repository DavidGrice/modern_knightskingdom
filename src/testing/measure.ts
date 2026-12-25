// How large a thing is as it stands: from every corner of it, not from boxes about its parts (a box about a turned part is
// larger than the part).
import * as THREE from 'three';
import { meshesOf } from '@/lib/meshesOf';

/** the box that just holds all of `thing`, or of what lies lower than `under` (metres) */
export function boxOf(thing: THREE.Object3D, under = Infinity): THREE.Box3 {
  thing.updateWorldMatrix(true, true);
  const box = new THREE.Box3(), three = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const { geometry, matrixWorld } of meshesOf(thing)) {
    const corners = geometry.getAttribute('position'), index = geometry.getIndex();
    for (let i = 0; i < (index ?? corners).count; i += 3) {
      three.forEach((p, k) => p.fromBufferAttribute(corners, index ? index.getX(i + k) : i + k).applyMatrix4(matrixWorld));
      if (Math.min(...three.map((p) => p.y)) < under) for (const p of three) box.expandByPoint(p);
    }
  }
  return box;
}
