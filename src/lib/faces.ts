// The faces of three toy figures: King Leo and Queen Leonora at the first challenge ground, and Cedric there and at the second.
//
// Those two maps were made before the original's pictures had their final numbers. The heads on them still ask for their faces by
// the old ones, and under those there are the workshop's mouse pointers by now: the King's face was black with an arrow in a
// corner, and Cedric had a dustbin for one, and a bursting brick for a mouth. Here they are given the faces that the same three
// have as figures (public/assets/minifigs), laid on their heads just as on those.
import * as THREE from 'three';
import { pictureName, pictureOn } from './modelPictures';

/** where the figures' pictures are */
const FACES = '/assets/minifigs/textures/';

interface Face {
  /** the picture that it should wear */
  picture: number;
  /** How that is laid on it: what a place on the picture is times, and plus, to be the same place on this one, across and up.
   *  (Fitted to the same heads of the figures' own: no corner is off by more than half a dot.) */
  across: readonly [times: number, plus: number];
  up: readonly [times: number, plus: number];
}

/** by the picture that is worn in its place */
const MISTAKEN: ReadonlyMap<number | null, Face> = new Map<number, Face>([
  [23, { picture: 115, across: [1.352, -1.53], up: [1.124, -0.123] }], // King Leo's
  [27, { picture: 111, across: [1.233, -1.35], up: [1.243, -0.08] }], // the Queen's
  [13, { picture: 116, across: [0.943, -0.918], up: [0.544, 0.406] }], // Cedric's, down to his nose
  [16, { picture: 116, across: [0.957, -0.933], up: [0.396, 0.018] }], // and the rest of it
]);

/** a picture's upper left dot, which is of the colour of the hair or the skin round a face */
const CORNER = [1 / 128, 1 / 128] as const;

/** Puts the right faces on those of `meshes`, a model from a .glb file, that wear a wrong one. */
export async function putFacesRight(meshes: readonly THREE.Mesh[]): Promise<void> {
  await Promise.all(meshes.map(async (mesh) => {
    const material = mesh.material as THREE.MeshStandardMaterial, face = MISTAKEN.get(pictureOn(material));
    if (!face || !material.map) return;
    const url = `${FACES}spr${face.picture}_64x64.png`;
    const loader = THREE.DefaultLoadingManager.getHandler(url) as THREE.TextureLoader | null ?? new THREE.TextureLoader();
    const picture = await loader.loadAsync(url).catch(() => null);
    if (!picture) return; // for want of a face the place is not to be missing
    // (as this one lies in its file, which is not turned upside down for the graphics card as others are)
    const { wrapS, wrapT, magFilter, minFilter, flipY, colorSpace } = material.map;
    material.map = Object.assign(picture, { wrapS, wrapT, magFilter, minFilter, flipY, colorSpace });
    material.name = pictureName(face.picture);
    lay(mesh.geometry.getAttribute('uv') as THREE.BufferAttribute, face);
  }));
}

/** Lays a face on the triangles whose corners lie at `uv` on the mistaken one, counted from its upper edge down. It is on the
 *  front of the head only: what is beyond it is of one colour. */
function lay(uv: THREE.BufferAttribute, { across, up }: Face): void {
  const on = (at: number) => at > -0.02 && at < 1.02, inside = (at: number) => THREE.MathUtils.clamp(at, 0, 1);
  for (let i = 0; i < uv.count; i += 3) {
    const corners = [i, i + 1, i + 2].map((k) => [uv.getX(k) * across[0] + across[1], 1 - ((1 - uv.getY(k)) * up[0] + up[1])] as const);
    const isOnFront = corners.every(([x, y]) => on(x) && on(y));
    corners.forEach(([x, y], k) => uv.setXY(i + k, ...(isOnFront ? [inside(x), inside(y)] as const : CORNER)));
  }
}
