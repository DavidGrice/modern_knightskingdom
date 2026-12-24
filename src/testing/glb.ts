// A model file read for a test, as the game reads it (game/models.ts) but for its pictures: there is nothing here to decode
// them with, and each is a small white one. For the tests that hold a rule against the real files, on a machine that has them
// (public/assets is not in the repository).
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { convertedPrints } from '@/lib/modelPrints';

const fileOf = (model: string): string => `public${model}`;

/** whether this machine has `model`, an address in the game ("/assets/worlds/template-01.glb") */
export const hasGlb = (model: string): boolean => existsSync(fileOf(model));

export async function loadGlb(model: string): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  loader.register(convertedPrints);
  loader.register(() => ({ name: 'no pictures', loadTexture: async () => new THREE.DataTexture(new Uint8Array(16).fill(255), 2, 2) }));
  const file = readFileSync(fileOf(model));
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '');
  return scene;
}
