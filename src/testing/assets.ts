// The game's own files (public/assets), read for a test by the loaders the game has: from this machine's disk, not fetched.
// For the tests that hold a rule against the real files, on a machine that has them: they are not in the repository.
//
// Pictures stay out of it, for there is nothing here to decode them with: each is a small white one.
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { ModelLoader } from '@/lib/modelLoader';
import { fileIn, namedBy } from '@/lib/movingParts';

const fileOf = (url: string): string => `public${fileIn(url)}`;

/** whether this machine has the file at `url`, an address in the game ("/assets/worlds/template-01.glb") */
export const hasFile = (url: string): boolean => existsSync(fileOf(url));

const white = (): THREE.Texture => new THREE.DataTexture(new Uint8Array(16).fill(255), 2, 2);

// every loader of three's that reads a file does so through this one
THREE.FileLoader.prototype.load = function read(this: THREE.FileLoader, url, onLoad, _onProgress, onError) {
  const file = fileOf(`${this.path ?? ''}${url}`);
  try {
    const { buffer, byteOffset, byteLength } = readFileSync(file);
    onLoad?.(this.responseType === 'arraybuffer' ? buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer : readFileSync(file, 'utf8'));
  } catch (error) { onError?.(error); }
};
// and so does what the game fetches itself
const { fetch } = globalThis;
globalThis.fetch = async (asked, how) => {
  if (typeof asked !== 'string' || !asked.startsWith('/')) return fetch(asked, how);
  return hasFile(asked) ? new Response(readFileSync(fileOf(asked))) : new Response(null, { status: 404 });
};
class NoPictures extends THREE.Loader<THREE.Texture> {
  override load(_url: string, onLoad?: (picture: THREE.Texture) => void): THREE.Texture {
    const picture = white();
    onLoad?.(picture);
    return picture;
  }
}
THREE.DefaultLoadingManager.addHandler(/\.png$/i, new NoPictures());

/** the loader of the game's model files (.glb) */
export function modelLoader(): ModelLoader {
  const loader = new ModelLoader();
  loader.register(() => ({ name: 'no pictures', loadTexture: async () => white() }));
  return loader;
}

/** the model at `url`, as the game has it (game/models.ts) */
export const loadGlb = async (url: string): Promise<THREE.Group> => namedBy(url, (await modelLoader().loadAsync(fileIn(url))).scene);
