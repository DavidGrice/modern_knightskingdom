// A model of the original's in another colour than its file has it in: what the player paints, and the loose bricks, which
// are all yellow there and are of any colour once something is built of them.
import type * as THREE from 'three';
import { materialsOf, meshesOf } from './meshesOf';

/** each material in the colours it has been painted: whatever is painted the same wears the same */
const coats = new WeakMap<THREE.Material, Map<number, THREE.Material>>();

function coatOf(material: THREE.Material, colour: THREE.Color): THREE.Material {
  const known = coats.get(material) ?? new Map<number, THREE.Material>(), name = colour.getHex();
  let coat = known.get(name) as THREE.MeshStandardMaterial | undefined;
  if (!coat) {
    coat = material.clone() as THREE.MeshStandardMaterial;
    coat.color.copy(colour);
    coat.vertexColors = false; // its studs' colour is the brick's own (lib/brickTops.ts), and this is another
    coats.set(material, known.set(name, coat));
  }
  return coat;
}

/** `object`, a copy of a model, painted all over. Whoever else has a copy keeps theirs as it was. */
export function painted<T extends THREE.Object3D>(object: T, colour: THREE.Color): T {
  for (const mesh of meshesOf(object)) {
    const wears = materialsOf(mesh).map((material) => coatOf(material, colour));
    mesh.material = Array.isArray(mesh.material) ? wears : wears[0];
  }
  return object;
}
