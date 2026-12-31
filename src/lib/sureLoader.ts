// Loads a model file whatever happens: one that will not come is asked for again, and in place of one that is missing or
// broken there is a stand-in that nobody sees (standIn.ts). A loader that failed would do so in the middle of drawing the
// world, and take all of it away for the sake of one barrel.
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { logError } from './errorLog';
import { ModelLoader } from './modelLoader';
import { modelName } from './modelName';
import { standIn } from './standIn';

/** how long it is waited until a file is asked for once more (milliseconds): a connection can be lost for a moment */
export const AGAIN_AFTER: readonly number[] = [500, 2000];

/** whether a file might come the next time: not if the server says that it has none */
function mayYetCome(error: unknown): boolean {
  const status = (error as { response?: Response } | null)?.response?.status;
  return !status || status >= 500 || status === 408 || status === 429;
}

export class SureLoader extends ModelLoader {
  override load(url: string, onLoad: (model: GLTF) => void, onProgress?: (event: ProgressEvent) => void): void {
    const ask = (nth: number): void => super.load(url, onLoad, onProgress, (error) => {
      if (nth < AGAIN_AFTER.length && mayYetCome(error)) {
        setTimeout(() => ask(nth + 1), AGAIN_AFTER[nth]);
        return;
      }
      logError(error, `model ${url}`);
      const scene = standIn(modelName(url));
      onLoad({ scene, scenes: [scene], animations: [], cameras: [], asset: {}, userData: {} } as unknown as GLTF);
    });
    ask(0);
  }
}
