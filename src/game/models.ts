'use client';
// The one way a model file (.glb) comes into the game. Every reader of a file shares what was loaded of it, whoever asked
// first, so what a loader has to know is said here for all of them: a file asked for past this module would have its
// pictures upside down for everybody (lib/modelPrints.ts).
import { useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import { KTX2Loader } from 'three-stdlib';
import { hangFlags } from '@/lib/modelFlags';
import { modelName } from '@/lib/modelName';
import { convertedPrints } from '@/lib/modelPrints';

/** Reads pictures compressed for the graphics card (KTX2), with a decoder of our own hosting (public/basis, copied out of
 *  three). No file has any yet: `npm run prepare-assets` makes them where the `ktx` tool is installed. One for the whole
 *  game, as it keeps workers. */
let ktx2: KTX2Loader | null = null;

/** The model at `url`, for as long as the component waits for it (Suspense). It is shared: clone it before changing or
 *  placing anything of it, its materials too. */
export function useModel(url: string): THREE.Group {
  const gl = useThree((s) => s.gl); // which kinds of compression this card knows
  const { scene } = useGLTF(url, true, true, (loader) => {
    loader.register(convertedPrints);
    ktx2 ??= new KTX2Loader().setTranscoderPath('/basis/');
    loader.setKTX2Loader(ktx2.detectSupport(gl));
  });
  hangFlags(modelName(url), scene);
  return scene;
}

/** has the model at `url` loaded before anybody needs it */
export const preloadModel = (url: string): void => useGLTF.preload(url, true, true, (loader) => { loader.register(convertedPrints); });

/** lets go of the model at `url`: the next to ask for it has it loaded again */
export const forgetModel = (url: string): void => useGLTF.clear(url);
