'use client';
// Loading an extracted model as its OBJ and MTL files: the figures, and the props whose parts have to be told apart,
// which only an OBJ names (lib/propRig.ts, lib/setBuild.ts).
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { colourTops } from '@/lib/brickTops';
import { cutToShape } from '@/lib/cardCutout';
import { unfurlObj } from '@/lib/cloth';
import { lightFlames } from '@/lib/flames';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { colourObj, ownColours } from '@/lib/modelColours';
import { putObjRight } from '@/lib/modelPoses';
import { mayYetCome, persist } from '@/lib/persist';
import { PLASTIC } from '@/lib/plastic';
import { smooth } from '@/lib/smooth';

/** `${file}.mtl`, then `${file}.obj` with its materials, both from `base` (the MTL's pictures too). A missing or broken
 *  file rejects; a missing picture does not. */
export async function loadObjMtl(base: string, file: string): Promise<THREE.Group> {
  return finished(file, await readObj(base, file, await readMtl(base, file)));
}

/** The workshop's lenient form (lib/setBuild.ts): without its MTL a model comes without colours, and without its OBJ
 *  there is none. One that may be there, and only would not come now, rejects. */
export async function loadObjOptionalMtl(base: string, file: string): Promise<THREE.Group | null> {
  const isMissing = (error: unknown): null => { if (mayYetCome(error)) throw error; return null; };
  const materials = await readMtl(base, file).catch(isMissing);
  const group = await readObj(base, file, materials).catch(isMissing);
  return group && finished(file, group);
}

interface Materials {
  creator: MTLLoader.MaterialCreator;
  /** until there are the pictures on them */
  pictures: Promise<unknown>;
}

async function readMtl(base: string, file: string): Promise<Materials> {
  const creator = await persist(() => new MTLLoader().setPath(base).loadAsync(`${file}.mtl`));
  // three hands out its materials before their pictures have come, and does not say when they do
  const pictures: Promise<void>[] = [], load = creator.loadTexture.bind(creator);
  creator.loadTexture = (url, mapping) => {
    let picture: THREE.Texture;
    pictures.push(new Promise((come) => { picture = load(url, mapping, () => come(), undefined, () => come()); }));
    return picture!;
  };
  creator.preload();
  return { creator, pictures: Promise.all(pictures) };
}

async function readObj(base: string, file: string, materials: Materials | null): Promise<THREE.Group> {
  const loader = new OBJLoader().setPath(base);
  if (materials) loader.setMaterials(materials.creator);
  const model = await persist(() => loader.loadAsync(`${file}.obj`));
  await materials?.pictures;
  return model;
}

/** Finishes a model as one is that comes as a .glb file (lib/modelLoader.ts): the same catapult is to look no other way
 *  once its arm is to move than it did standing still. */
async function finished(file: string, model: THREE.Group): Promise<THREE.Group> {
  const parts = meshesOf(model);
  await putObjRight(file, parts);
  await ownColours(file, (_, material) => parts.flatMap(materialsOf).filter(({ name }) => name === material));
  const worn = new Map<THREE.Material, THREE.Material>(); // several parts may wear one material: they still do
  const wear = (material: THREE.Material): THREE.Material => {
    if (!worn.has(material)) worn.set(material, cutToShape(plastic(material as THREE.MeshPhongMaterial)));
    return worn.get(material)!;
  };
  for (const part of parts) {
    part.material = Array.isArray(part.material) ? part.material.map(wear) : wear(part.material);
    // each part by itself: here it is known which face is whose
    smooth([part.geometry]);
    colourTops([part]);
  }
  await colourObj(file, parts);
  lightFlames(parts);
  await unfurlObj(file, parts);
  return model;
}

/** (their facets are turned either way) */
const plastic = ({ name, color, map, transparent, opacity }: THREE.MeshPhongMaterial): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({
  ...PLASTIC, name, color, map, transparent, opacity, side: THREE.DoubleSide,
});
