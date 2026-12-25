// The model of a siege engine for a test, for the original's own is not on the machine that runs the tests: as large as that
// is, and whatever moves on it (lib/engineParts.ts) is where it has it. Of each such thing there is a speck to be seen.
import * as THREE from 'three';
import { enginePartsOf, takeApart, type InFile, type MovingPart } from '@/lib/engineParts';
import { meshesOf } from '@/lib/meshesOf';
import { standUpright } from '@/lib/obj/standUpright';
import type { PieceHeight } from '@/lib/scale';

const all = (parts: readonly MovingPart[]): MovingPart[] => parts.flatMap((part) => [part, ...all(part.carries ?? [])]);

/** its file, as it was loaded and taken apart */
function fileOf(name: string): THREE.Group {
  const { foot: [x, y, z], size: [w, h, d], moves } = enginePartsOf(name)!, parts = all(moves);
  /** the corners of the triangles of each of its meshes: as many as its table speaks of */
  const corners: number[][] = [];
  const speck = ([px, py, pz]: InFile) => [px, py, pz, px + 0.1, py, pz, px, py, pz + 0.1];
  for (const { runs, about } of parts) {
    for (const [of, first, count] of runs) for (let t = first; t < first + count; t++) (corners[of] ??= []).splice(t * 9, 9, ...speck(about));
  }
  const root = new THREE.Group();
  for (const mesh of corners) {
    const at = Array.from({ length: mesh?.length ?? 0 }, (_, i) => mesh[i] ?? [x, y, z][i % 3]);
    root.add(new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), new THREE.MeshStandardMaterial(),
    ));
  }
  // and one that reaches from one end of it to the other
  const whole = [x - w / 2, y, z - d / 2, x + w / 2, y - h, z + d / 2, x, y, z];
  root.add(new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(whole, 3)), new THREE.MeshStandardMaterial(),
  ));
  takeApart(name, meshesOf(root));
  return root;
}

/** the engine whose model is called `name` as it stands in the game, `height` tall */
export const engineModel = (name: string, height?: PieceHeight): THREE.Group => new THREE.Group().add(standUpright(name, fileOf(name), height));
