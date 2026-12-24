import type * as THREE from 'three';

/** every mesh of `root`: those under it, and itself if it is one */
export function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  return meshes;
}

/** the materials of `mesh`, which has one or a list of them */
export const materialsOf = (mesh: THREE.Mesh): THREE.Material[] => [mesh.material].flat();
