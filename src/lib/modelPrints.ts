// The pictures on the models (the lion on a banner, the studs on a brick, the bend of a road), as the original game has
// them.
//
// The model files (.glb) were made from OBJ files by a converter of the project's own, number for number: it signs them
// as their `generator`. But an OBJ file tells a place on a picture from the picture's lower edge up, and a GLB from its
// upper edge down, so every picture in them lies upside down. The same models read as OBJ files (lib/obj/load.ts) have
// them right.
import type * as THREE from 'three';
import { colourTops } from './brickTops';
import { lightFlames } from './flames';
import { materialsOf, meshesOf } from './meshesOf';
import { pictureIn, pictureName } from './modelPictures';

const CONVERTER = 'knightskingdom gltf_writer.py';

/** what of a loaded file this needs: of either GLTFLoader's, three's own or three-stdlib's */
interface LoadedModel {
  asset: { generator?: string };
  scenes: THREE.Object3D[];
  parser: {
    json: {
      materials?: { pbrMetallicRoughness?: { baseColorTexture?: { index: number } } }[];
      textures?: { source?: number }[];
      images?: { bufferView?: number }[];
    };
    /** which of the file's things each of three's was made of */
    associations: Map<unknown, { materials?: number }>;
    getDependency(type: string, index: number): Promise<unknown>;
  };
}

/** A plugin for a GLTFLoader (`loader.register`; the same one twice counts once): puts the pictures of each file that
 *  converter made right as it is loaded, before anybody has it. A file made in any other way is left as it is. */
export const convertedPrints = () => ({
  name: 'converted_prints',
  afterRoot: async (model: LoadedModel): Promise<void> => {
    if (model.asset.generator !== CONVERTER) return;
    const meshes = model.scenes.flatMap(meshesOf);
    turnUpright(meshes);
    await namePictures(meshes, model.parser);
    // with some of them the original does more than print them on a face
    colourTops(meshes);
    lightFlames(meshes);
  },
});

function turnUpright(meshes: THREE.Mesh[]): void {
  // (two meshes may share theirs)
  for (const uv of new Set(meshes.map((mesh) => mesh.geometry.getAttribute('uv')))) {
    if (uv) for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  }
}

/** names the materials of `meshes` by the pictures they wear, as far as those are known by sight */
async function namePictures(meshes: THREE.Mesh[], parser: LoadedModel['parser']): Promise<void> {
  const { json, associations } = parser;
  await Promise.all([...new Set(meshes.flatMap(materialsOf))].map(async (material) => {
    const texture = json.materials?.[associations.get(material)?.materials ?? -1]?.pbrMetallicRoughness?.baseColorTexture;
    const picture = json.images?.[json.textures?.[texture?.index ?? -1]?.source ?? -1]?.bufferView;
    const number = picture === undefined ? undefined : pictureIn(await parser.getDependency('bufferView', picture) as ArrayBuffer);
    if (number !== undefined) material.name = pictureName(number);
  }));
}
