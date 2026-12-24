// The pictures on the models (the lion on a banner, the glass in a window, the bend of a road), the right way up.
//
// The model files (.glb) were made from OBJ files by a converter of the project's own, number for number: it signs them
// as their `generator`. But an OBJ file tells a place on a picture from the picture's lower edge up, and a GLB from its
// upper edge down, so every picture in them lies upside down. The same models read as OBJ files (lib/obj/load.ts) have
// them right.
import type * as THREE from 'three';

const CONVERTER = 'knightskingdom gltf_writer.py';

/** what of a loaded file this needs: of either GLTFLoader's, three's own or three-stdlib's */
interface LoadedModel {
  asset: { generator?: string };
  scenes: THREE.Object3D[];
}

/** A plugin for a GLTFLoader (`loader.register`; the same one twice counts once): turns the pictures of each file that
 *  converter made as it is loaded, before anybody has it. A file made in any other way is left as it is. */
export const printsUpright = () => ({
  name: 'prints_upright',
  afterRoot: async (model: LoadedModel): Promise<void> => {
    if (model.asset.generator !== CONVERTER) return;
    const turned = new Set<unknown>(); // two meshes may share theirs
    for (const scene of model.scenes) {
      scene.traverse((o) => {
        const uv = (o as THREE.Mesh).geometry?.getAttribute('uv');
        if (!uv || turned.has(uv)) return;
        turned.add(uv);
        for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      });
    }
  },
});
