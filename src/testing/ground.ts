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

/** Something that stands on it: a block `hx` and `hz` metres to each side of (x, z), from `bottom` up to `top`. */
export function block(x: number, z: number, hx: number, hz: number, top: number, bottom = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, top - bottom, hz * 2), new THREE.MeshBasicMaterial());
  mesh.position.set(x, (top + bottom) / 2, z);
  return mesh;
}

/** Land from x0 to x1 and z0 to z1: `y0` high along its west side, `y1` along its east side. */
export function slope(x0: number, x1: number, z0: number, z1: number, y0: number, y1 = y0): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, z0, x0, y0, z1, x1, y1, z1, x1, y1, z0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}
