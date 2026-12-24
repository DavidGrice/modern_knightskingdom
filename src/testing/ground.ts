// Ground to stand on in a test: laid with mountGround or layHomeGround (game/ground.ts).
import * as THREE from 'three';

/** A square of it, `half` metres to each side of (x, z): y high in the middle, and `rise` higher with every metre to the
 *  east. */
export function plate(x: number, y: number, z: number, half: number, rise = 0): THREE.Group {
  const square = new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2), corners = square.getAttribute('position');
  for (let i = 0; i < corners.count; i++) corners.setY(i, corners.getX(i) * rise);
  const mesh = new THREE.Mesh(square, new THREE.MeshBasicMaterial());
  mesh.position.set(x, y, z);
  return new THREE.Group().add(mesh);
}
