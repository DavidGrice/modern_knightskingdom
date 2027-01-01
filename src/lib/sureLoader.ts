// Loads a model file whatever happens: one that will not come is asked for again, and in place of one that is missing or
// broken there is a stand-in that nobody sees (standIn.ts). A loader that failed would do so in the middle of drawing the
// world, and take all of it away for the sake of one barrel.
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { logError } from './errorLog';
import { ModelLoader } from './modelLoader';
import { modelName } from './modelName';
import { AGAIN_AFTER, mayYetCome } from './persist';
import { standIn } from './standIn';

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
