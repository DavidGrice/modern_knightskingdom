'use client';
// Loading an extracted model as its OBJ and MTL files: the figures, and the props whose parts have to be told apart,
// which only an OBJ names (lib/propRig.ts, lib/setBuild.ts).
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { colourTops } from '@/lib/brickTops';
import { lightFlames } from '@/lib/flames';
import { meshesOf } from '@/lib/meshesOf';
import { colourObj } from '@/lib/modelColours';
import { putObjRight } from '@/lib/modelPoses';

/** the material a model wears in place of one that its MTL file describes */
export type Finish = (material: THREE.MeshPhongMaterial) => THREE.Material;

/** The finish of the props: what each wears in its .glb file, which most of them are drawn from. Left as MTLLoader reads
 *  it, the same catapult is darker once its arm is to move than it was standing still: that takes the file's colours for
 *  a screen's, where the .glb has them, number for number, for the strength of light. */
export const propFinish = ({ name, color, map, transparent, opacity }: THREE.MeshPhongMaterial): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({
  name, color: color.clone().convertLinearToSRGB(), map, transparent, opacity, roughness: 0.8, metalness: 0, side: THREE.DoubleSide,
});

/** `${file}.mtl`, then `${file}.obj` with its materials, both from `base` (the MTL's pictures too). A missing or broken
 *  file rejects. */
export async function loadObjMtl(base: string, file: string, finish?: Finish): Promise<THREE.Group> {
  return finished(file, await readObj(base, file, await readMtl(base, file)), finish);
}

/** The workshop's lenient form (lib/setBuild.ts): without its MTL a model comes without colours, and without its OBJ
 *  there is none. */
export async function loadObjOptionalMtl(base: string, file: string, finish?: Finish): Promise<THREE.Group | null> {
  const materials = await readMtl(base, file).catch(() => null);
  const group = await readObj(base, file, materials).catch(() => null);
  return group && finished(file, group, finish);
}

async function readMtl(base: string, file: string): Promise<MTLLoader.MaterialCreator> {
  const materials = await new MTLLoader().setPath(base).loadAsync(`${file}.mtl`);
  materials.preload();
  return materials;
}

function readObj(base: string, file: string, materials: MTLLoader.MaterialCreator | null): Promise<THREE.Group> {
  const loader = new OBJLoader().setPath(base);
  if (materials) loader.setMaterials(materials);
  return loader.loadAsync(`${file}.obj`);
}

async function finished(file: string, model: THREE.Group, finish?: Finish): Promise<THREE.Group> {
  const parts = meshesOf(model);
  await putObjRight(file, parts);
  const worn = new Map<THREE.Material, THREE.Material>(); // several parts may wear one material: they still do
  const wear = (material: THREE.Material): THREE.Material => {
    if (finish && !worn.has(material)) worn.set(material, finish(material as THREE.MeshPhongMaterial));
    return worn.get(material) ?? material;
  };
  for (const part of parts) {
    part.material = Array.isArray(part.material) ? part.material.map(wear) : wear(part.material);
    colourTops([part]); // by itself: here it is known which face is whose
  }
  await colourObj(file, parts);
  lightFlames(parts);
  return model;
}
