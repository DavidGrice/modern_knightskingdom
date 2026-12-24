// The original's minifigures as their files have them, taken apart at the joints: what a figure of the game is put together
// from (assemble.ts), and what it wears and holds (moulds.ts).
import * as THREE from 'three';
import { loadedOnce } from '../loadCache';
import { meshesOf } from '../meshesOf';
import { loadObjMtl, type Finish } from '../obj/load';
import { smooth } from '../smooth';
import { figureInFile, intoBone, jointsOf, type Joint } from './figures';
import { BONES, type RigBone } from './joints';

export interface Donor {
  /** its joints, and what is drawn of the bone at each, in that bone's frame */
  bones: Readonly<Partial<Record<RigBone, Joint & { meshes: readonly THREE.Mesh[] }>>>;
  /** each part by its number in the file, in the frame it goes with: a bone's own; for what a hand holds the same, but from
   *  the middle of the ring, which it goes through */
  parts: ReadonlyMap<number, THREE.Mesh>;
}

/** Their plastic: it shines softly in the original, where our files have it glint. (Its facets are turned either way.) */
const plastic: Finish = (material) => Object.assign(material, {
  shininess: 28, specular: new THREE.Color().setScalar(0.05), side: THREE.DoubleSide,
});

export const loadDonor = loadedOnce(async (name): Promise<Donor> => {
  const [model, figure] = await Promise.all([loadObjMtl('/assets/minifigs/', name, plastic), figureInFile(name)]);
  const inFile = new Map(meshesOf(model).map((part) => [parseInt(part.name, 10), part]));
  const parts = new Map<number, THREE.Mesh>();
  const take = (number: number, into: THREE.Matrix4): THREE.Mesh => {
    const part = inFile.get(number);
    if (!part) throw new Error(`"${name}" has no part ${number}`);
    smooth(part.geometry);
    const mesh = new THREE.Mesh(part.geometry.applyMatrix4(into), part.material);
    mesh.name = part.name;
    mesh.castShadow = true;
    parts.set(number, mesh);
    return mesh;
  };

  const joints = jointsOf(figure);
  const bones: Partial<Record<RigBone, Joint & { meshes: THREE.Mesh[] }>> = {};
  for (const bone of BONES) {
    const own = figure[bone], joint = joints[bone];
    if (!own || !joint) continue;
    const into = intoBone(own);
    bones[bone] = { ...joint, meshes: own.parts.map((number) => take(number, into)) };
    for (const number of own.holds ?? []) take(number, intoBone(own, own.grip));
  }
  return { bones, parts };
});
