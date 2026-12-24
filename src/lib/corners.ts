// The corners of a model's triangles, which in its file each triangle has to itself.
import * as THREE from 'three';

/** One number for the place of the `i`th. Two places have one only if they are the same: the files give each coordinate to
 *  so many digits, and no two sums of such with these weights come out alike. */
export const spotOf = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number): number =>
  at.getX(i) + at.getY(i) * Math.SQRT2 + at.getZ(i) * Math.PI;

/** Their colours, which tint what a material that has `vertexColors` draws there. They are white until they are set. */
export function coloursOf(geometry: THREE.BufferGeometry): THREE.BufferAttribute | THREE.InterleavedBufferAttribute {
  if (!geometry.getAttribute('color')) {
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * geometry.getAttribute('position').count).fill(1), 3));
  }
  return geometry.getAttribute('color');
}
