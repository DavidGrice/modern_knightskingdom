import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { describe, expect, it } from 'vitest';
import { hasGlb, loadGlb } from '@/testing/glb';
import { printsUpright } from './modelPrints';

/** A model file (.glb) signed `generator`: a triangle in two meshes, which share where its corners are on the picture. */
function modelFile(generator: string): ArrayBuffer {
  const numbers = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, /* on the picture: */ 0, 0, 1, 0.25, 0.5, 1]);
  const attributes = { POSITION: 0, TEXCOORD_0: 1 };
  let json = JSON.stringify({
    asset: { version: '2.0', generator },
    scenes: [{ nodes: [0, 1] }], nodes: [{ mesh: 0 }, { mesh: 1 }],
    meshes: [{ primitives: [{ attributes }] }, { primitives: [{ attributes }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
    ],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 24 }],
    buffers: [{ byteLength: 60 }],
  });
  json = json.padEnd(Math.ceil(json.length / 4) * 4);
  const file = Buffer.alloc(12 + 8 + json.length + 8 + 60);
  file.write('glTF', 0);
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(json.length, 12);
  file.write(`JSON${json}`, 16);
  file.writeUInt32LE(60, 20 + json.length);
  file.write('BIN\0', 24 + json.length);
  Buffer.from(numbers.buffer).copy(file, 28 + json.length);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer;
}
const meshesOf = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  return meshes;
};

describe('printsUpright', () => {
  /** where each corner of each mesh is on its picture, once loaded */
  const loaded = async (generator: string) => {
    const loader = new GLTFLoader();
    loader.register(printsUpright);
    loader.register(printsUpright); // (whoever loads the next model says so again)
    const { scene } = await loader.parseAsync(modelFile(generator), '');
    return meshesOf(scene).map((mesh) => [...mesh.geometry.getAttribute('uv').array]);
  };

  it("turns the pictures of the converter's own files over, once, whoever shares them", async () => {
    const upright = [0, 1, 1, 0.75, 0.5, 0];
    expect(await loaded('knightskingdom gltf_writer.py')).toEqual([upright, upright]);
  });

  it('leaves a file made in any other way as it is', async () => {
    const asItIs = [0, 0, 1, 0.25, 0.5, 1];
    expect(await loaded('Khronos glTF Blender I/O v4.2.70')).toEqual([asItIs, asItIs]);
  });

  // King Leo's horse, which the game has both ways: its bridle is a picture
  const [glb, obj] = ['/assets/props/creatures/l7339200.glb', 'public/assets/props/objrig/l7339200.obj'];
  it.skipIf(!hasGlb(glb) || !existsSync(obj))('has them as the OBJ files do, which count from the lower edge up (this machine only)', async () => {
    /** each corner of the model, and where it is on its picture from the upper edge down */
    const corners = (root: THREE.Object3D, down: (v: number) => number): string[] => meshesOf(root).flatMap((mesh) => {
      const { position, uv } = mesh.geometry.attributes;
      return uv ? Array.from({ length: uv.count }, (_, i) => [
        position.getX(i), position.getY(i), position.getZ(i), uv.getX(i), Math.fround(down(uv.getY(i))),
      ].map((n) => n + 0).join(' ')) : [];
    });
    const wanted = new Set(corners(new OBJLoader().parse(readFileSync(obj, 'utf8')), (v) => 1 - v));
    const found = corners(await loadGlb(glb), (v) => v);
    expect(found.length).toBeGreaterThan(100);
    expect(found.filter((corner) => !wanted.has(corner))).toEqual([]);
  });
});
