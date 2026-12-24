'use client';
// The one way a model file (.glb) comes into the game. Every reader of a file shares what was loaded of it, and so has it
// as the original game has the model, which the file alone does not (lib/modelLoader.ts).
import { useLoader, useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { ModelLoader } from '@/lib/modelLoader';

/** Reads pictures compressed for the graphics card (KTX2), with a decoder of our own hosting (public/basis, copied out of
 *  three). No file has any yet: `npm run prepare-assets` makes them where the `ktx` tool is installed. One for the whole
 *  game, as it keeps workers. */
let ktx2: KTX2Loader | null = null;

/** The model at `url`, for as long as the component waits for it (Suspense). It is shared: clone it before changing or
 *  placing anything of it, its materials too. */
export function useModel(url: string): THREE.Group {
  const gl = useThree((s) => s.gl); // which kinds of compression this card knows
  return useLoader(ModelLoader, url, (loader) => {
    ktx2 ??= new KTX2Loader().setTranscoderPath('/basis/');
    loader.setKTX2Loader(ktx2.detectSupport(gl));
  }).scene;
}

/** has the model at `url` loaded before anybody needs it */
export const preloadModel = (url: string): void => useLoader.preload(ModelLoader, url);

/** lets go of the model at `url`: the next to ask for it has it loaded again */
export const forgetModel = (url: string): void => useLoader.clear(ModelLoader, url);
