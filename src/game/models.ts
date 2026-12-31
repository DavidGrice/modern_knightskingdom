'use client';
// The one way a model file (.glb) comes into the game (but for the stone that is set into weapons: lib/rig/seats.ts). Every reader of a file shares what was loaded of it, and so has it
// as the original game has the model, which the file alone does not (lib/modelLoader.ts). An address may name one part of the
// model alone, one that moves ("…/oc6098-2.glb#gate") or one that does not ("…/oc6096-5.glb#ladder"): lib/movingParts.ts. One whose file is missing
// or broken is simply not to be seen (lib/sureLoader.ts).
import { useLoader, useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { SureLoader } from '@/lib/sureLoader';
import { fileIn, namedBy } from '@/lib/movingParts';

/** Reads pictures compressed for the graphics card (KTX2), with a decoder of our own hosting (public/basis, copied out of
 *  three). No file has any yet: `npm run prepare-assets` makes them where the `ktx` tool is installed. One for the whole
 *  game, as it keeps workers. */
let ktx2: KTX2Loader | null = null;

/** The models at `urls`, for as long as the component waits for them (Suspense): as many as there are, and from one render
 *  to the next there may be more or fewer. They are shared: clone one before changing or placing anything of it, its
 *  materials too. */
export function useModels(urls: readonly string[]): THREE.Group[] {
  const gl = useThree((s) => s.gl); // which kinds of compression this card knows
  const files = urls.map(fileIn);
  if (files.length > 1) files.forEach(preloadModel); // (all at once: each of them is waited for below)
  // (useLoader is no hook, whatever its name: it only looks a file up, and may be called as often as one likes)
  return urls.map((url, i) => namedBy(url, useLoader(SureLoader, files[i], (loader) => {
    ktx2 ??= new KTX2Loader().setTranscoderPath('/basis/');
    loader.setKTX2Loader(ktx2.detectSupport(gl));
  }).scene));
}

/** the model at `url`, in the same way */
export const useModel = (url: string): THREE.Group => useModels([url])[0];

/** has the model at `url` loaded before anybody needs it */
export const preloadModel = (url: string): void => useLoader.preload(SureLoader, fileIn(url));

/** lets go of the model at `url`: the next to ask for it has it loaded again */
export const forgetModel = (url: string): void => useLoader.clear(SureLoader, fileIn(url));
