// The corners of a model's triangles, which in its file each triangle has to itself.
import * as THREE from 'three';

/** Some of a model's triangles that follow one another: which of its meshes, or of its parts, they are in, the first of
 *  them, and how many. */
export type Run = readonly [of: number, first: number, count: number];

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

/** Takes some of their triangles out of a model's `meshes`: here they are in a geometry of their own, with so much of what
 *  those say of their corners. Which they were stands in its `userData.runs`. */
export function takeOut(meshes: readonly THREE.Mesh[], runs: readonly Run[], names: readonly string[]): THREE.BufferGeometry {
  const taken = Object.assign(new THREE.BufferGeometry(), { userData: { runs } }), corners = runs.map(([of, first, count]) => ({ of: meshes[of].geometry, from: 3 * first, to: 3 * (first + count) }));
  const many = corners.reduce((sum, { from, to }) => sum + to - from, 0);
  for (const name of names) {
    const { itemSize } = corners[0].of.getAttribute(name), all = new THREE.BufferAttribute(new Float32Array(many * itemSize), itemSize);
    let k = 0;
    for (const { of, from, to } of corners) {
      const theirs = of.getAttribute(name);
      for (let i = from; i < to; i++, k++) for (let c = 0; c < itemSize; c++) all.setComponent(k, c, theirs.getComponent(i, c));
    }
    taken.setAttribute(name, all);
  }
  // Whoever asks for some of a mesh's triangles does so by their numbers (game/data/bakes.ts), so none may go from it. But one
  // whose corners are all in one place shows nowhere.
  for (const { of, from, to } of corners) {
    const at = of.getAttribute('position');
    for (let i = from; i < to; i++) at.setXYZ(i, at.getX(i - i % 3), at.getY(i - i % 3), at.getZ(i - i % 3));
  }
  return taken;
}
