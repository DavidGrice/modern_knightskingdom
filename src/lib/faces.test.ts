import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { putFacesRight } from './faces';
import { meshesOf } from './meshesOf';
import { pictureOn } from './modelPictures';

/** a mesh that wears picture `name`, whose corners lie there on it: counted from the upper edge down */
function wearing(name: string, corners: readonly number[]): THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> {
  const geometry = new THREE.BufferGeometry().setAttribute('uv', new THREE.Float32BufferAttribute(corners, 2));
  const map = Object.assign(new THREE.Texture(), { flipY: false, colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping });
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name, map }));
}
const FACE = '/assets/minifigs/textures/spr115_64x64.png';

describe('a head that wears a wrong picture', () => {
  it('is given the face it has as a figure, laid on its front, and one colour all round', async () => {
    const front = [1.51, 1 - 0.87, 1.26, 1 - 0.24, 1.75, 1 - 0.11], back = [2.5, 0.13, 2.25, 0.76, 2.5, 0.76];
    const king = wearing('tex023', [...front, ...back]), { map } = king.material;
    await putFacesRight([king]);
    expect(pictureOn(king.material)).toBe(115);
    expect(king.material.map).not.toBe(map);
    expect(king.material.map).toMatchObject({ flipY: false, colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping });
    const at = [...king.geometry.getAttribute('uv').array].map((v) => Number(v.toFixed(2)));
    // the middle of the brow, the corner of a cheek, and the chin on the other side
    expect(at).toEqual([0.51, 0.15, 0.17, 0.85, 0.84, 1, 0.01, 0.01, 0.01, 0.01, 0.01, 0.01]);
  });

  it('keeps it if the right one is not to be had', async () => {
    class NotThere extends THREE.Loader<THREE.Texture> {
      override load(_url: string, _onLoad: unknown, _onProgress: unknown, onError?: (error: unknown) => void) { onError?.(new Error('404')); }
    }
    const asked = vi.spyOn(THREE.DefaultLoadingManager, 'getHandler').mockReturnValue(new NotThere());
    const king = wearing('tex023', [1.5, 0.1, 1.3, 0.8, 1.7, 0.8]);
    await putFacesRight([king]);
    expect(asked).toHaveBeenCalledWith(FACE);
    asked.mockRestore();
    expect(pictureOn(king.material)).toBe(23);
  });

  it('is no other: a face that is right stays as it is', async () => {
    const richard = wearing('tex110', [0.2, 0.2, 0.8, 0.2, 0.5, 0.8]), { map } = richard.material;
    await putFacesRight([richard, new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial())]);
    expect(richard.material.map).toBe(map);
  });

  const grounds = { '/assets/worlds/challenge-1.glb': [111, 115, 116, 116], '/assets/worlds/challenge-2.glb': [116, 116] };
  it.skipIf(![FACE, ...Object.keys(grounds)].every(hasFile))('is found on the figures at the first two challenge grounds (this machine only)', async () => {
    for (const [url, faces] of Object.entries(grounds)) {
      const worn = meshesOf(await loadGlb(url)).map(({ material }) => pictureOn(material as THREE.Material));
      expect(worn.filter((picture) => picture === null || picture < 60 && ![1, 2, 3, 4, 5, 10].includes(picture)).filter((picture) => picture !== null), url).toEqual([]);
      expect(worn.filter((picture) => picture !== null && picture > 110 && picture < 118).sort(), url).toEqual(faces);
    }
  });
});
