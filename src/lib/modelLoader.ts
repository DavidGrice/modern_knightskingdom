// Loading a model file (.glb), as the original game has the model.
//
// The files were made from the original's models by a converter of the project's own, which signs them as their
// `generator`. It gets a few things wrong, and is not to be touched. So a file of its making is finished here as it is
// loaded, before anybody has it: its parts are put right, its pictures turned upright, what the original does with some of
// those pictures is done, and its gold and silver are polished. A file made in any other way is left as it is.
//
// (The same models are read as OBJ files too: lib/obj/load.ts.)
import type * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { colourTops } from './brickTops';
import { lightFlames } from './flames';
import { materialsOf, meshesOf } from './meshesOf';
import { colourGlb } from './modelColours';
import { modelName } from './modelName';
import { pictureIn, pictureName } from './modelPictures';
import { putGlbRight } from './modelPoses';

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
  turnUpright(meshes);
  await namePictures(meshes, parser);
  // with some of them the original does more than print them on a face
  colourTops(meshes);
  lightFlames(meshes);
  await colourGlb(name, meshes);
}

/** The files were made from OBJ files, number for number. But an OBJ file tells a place on a picture from the picture's
 *  lower edge up, and a GLB from its upper edge down: every picture lies upside down in them. */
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
