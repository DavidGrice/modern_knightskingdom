// Loading a model file (.glb), as the original game has the model.
//
// The files were made from the original's models by a converter of the project's own, which signs them as their
// `generator`. It gets a few things wrong, and is not to be touched. So a file of its making is finished here as it is
// loaded, before anybody has it: its parts are put right, what is round is made to look it, its colours are made as strong as
// they are meant, its pictures turned upright, what the original does with some of those pictures is done, its gold and
// silver are polished and its glass is thinned, its flags wave, and what has something that moves, as siege engines do, is
// taken apart into that and the rest. The land and the trees of the original's landscapes do not shine as its bricks do. A
// file made in any other way is left as it is.
//
// (The same models are read as OBJ files too: lib/obj/load.ts.)
import type * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { colourTops } from './brickTops';
import { cutToShape } from './cardCutout';
import { unfurlGlb } from './cloth';
import { putFacesRight } from './faces';
import { takeApart } from './movingParts';
import { lightFlames } from './flames';
import { materialsOf, meshesOf } from './meshesOf';
import { dull } from './landscape';
import { colourGlb, ownColours } from './modelColours';
import { modelName } from './modelName';
import { pictureIn, pictureName } from './modelPictures';
import { putGlbRight } from './modelPoses';
import { PLASTIC } from './plastic';
import { castAndCatchShadows } from './shadows';
import { smooth } from './smooth';

const CONVERTER = 'knightskingdom gltf_writer.py';

export class ModelLoader extends GLTFLoader {
  override load(url: string, onLoad: (model: GLTF) => void, onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void): void {
    super.load(url, (model) => { finishModel(modelName(url), model).then(() => onLoad(model)).catch(onError); }, onProgress, onError);
  }
}

/** finishes `model`, as three reads it from the file called `name` */
export async function finishModel(name: string, { asset, scenes, parser }: GLTF): Promise<void> {
  if (asset.generator !== CONVERTER) return;
  const meshes = scenes.flatMap(meshesOf);
  await putGlbRight(name, meshes);
  smooth(meshes.map(({ geometry }) => geometry));
  turnUpright(meshes);
  await namePictures(meshes, parser);
  await putFacesRight(meshes);
  finishMaterials(meshes);
  await ownColours(name, (mesh) => materialsOf(meshes[mesh]));
  // with some of them the original does more than print them on a face
  colourTops(meshes);
  lightFlames(meshes);
  await colourGlb(name, meshes);
  await unfurlGlb(name, meshes);
  takeApart(name, scenes.flatMap(meshesOf)); // (with those that there are more by now)
  for (const mesh of scenes.flatMap(meshesOf)) castAndCatchShadows(mesh);
}

/** The files were made from OBJ files, number for number. But the colours there are a screen's, and a GLB gives them for the
 *  strength of light: every colour that is no picture's came out as pale as if there were milk in it, and as dull as chalk. */
function finishMaterials(meshes: THREE.Mesh[]): void {
  const finished = new Map(([...new Set(meshes.flatMap(materialsOf))] as THREE.MeshStandardMaterial[]).map((material) => {
    material.color.convertSRGBToLinear();
    return [material as THREE.Material, dull(cutToShape(Object.assign(material, PLASTIC)))];
  }));
  for (const mesh of meshes) mesh.material = finished.get(mesh.material as THREE.Material)!;
}

/** And an OBJ file tells a place on a picture from the picture's lower edge up, and a GLB from its upper edge down: every
 *  picture lies upside down in them. */
function turnUpright(meshes: THREE.Mesh[]): void {
  // (two meshes may share theirs)
  for (const uv of new Set(meshes.map((mesh) => mesh.geometry.getAttribute('uv')))) {
    if (uv) for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  }
}

interface FileContents {
  materials?: { pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[];
  textures?: { source?: number }[];
  images?: { bufferView?: number }[];
}

/** names the materials of `meshes` by the pictures they wear, as far as those are known by sight */
async function namePictures(meshes: THREE.Mesh[], parser: GLTF['parser']): Promise<void> {
  const { materials, textures, images } = parser.json as FileContents;
  await Promise.all([...new Set(meshes.flatMap(materialsOf))].map(async (material) => {
    const texture = materials?.[parser.associations.get(material)?.materials ?? -1]?.pbrMetallicRoughness?.baseColorTexture;
    const picture = images?.[textures?.[texture?.index ?? -1]?.source ?? -1]?.bufferView;
    const number = picture === undefined ? undefined : pictureIn(await parser.getDependency('bufferView', picture) as ArrayBuffer);
    if (number !== undefined) material.name = pictureName(number);
  }));
}
