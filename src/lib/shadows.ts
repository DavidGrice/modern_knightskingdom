import type * as THREE from 'three';
import { isFlame } from './flames';

/** Has `mesh`, a part of a model, cast a shadow and catch those of others. A flame only catches them: it is light. */
export function castAndCatchShadows(mesh: THREE.Mesh): void {
  mesh.castShadow = !isFlame(mesh.material);
  mesh.receiveShadow = true;
}
