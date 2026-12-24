import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { describe, expect, it } from 'vitest';
import { hasGlb, loadGlb } from '@/testing/glb';
import { isFlame } from './flames';
import { meshesOf } from './meshesOf';
import { convertedPrints } from './modelPrints';

const CONVERTER = 'knightskingdom gltf_writer.py';

/** what a PNG file ends with: the checksum of its data, and a closing part */
const png = (checksum: number): Uint8Array => {
  const end = Buffer.alloc(24);
  end.writeUInt32BE(checksum, 8);
  return end.fill('IEND', 16, 20);
};

/** A model file (.glb) signed `generator`: a triangle in a mesh for each of `pictures`, in a material that wears it (or
 *  none), all of which share where their corners are, and where on their pictures. */
function modelFile(generator: string, pictures: (Uint8Array | null)[]): ArrayBuffer {
  const numbers = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, /* on the picture: */ 0, 0, 1, 0.25, 0.5, 1]).buffer);
  const files = pictures.filter((p) => p !== null);
  const parts = [numbers.subarray(0, 36), numbers.subarray(36), ...files.map((p) => Buffer.from(p))];
  const binary = Buffer.concat(parts);
  const attributes = { POSITION: 0, TEXCOORD_0: 1 };
  let json = JSON.stringify({
    asset: { version: '2.0', generator },
    scenes: [{ nodes: pictures.map((_, i) => i) }], nodes: pictures.map((_, i) => ({ mesh: i })),
    meshes: pictures.map((_, i) => ({ primitives: [{ attributes, material: i }] })),
    materials: pictures.map((p) => ({ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1], ...(p && { baseColorTexture: { index: files.indexOf(p) } }) } })),
    textures: files.map((_, i) => ({ source: i })),
    images: files.map((_, i) => ({ bufferView: 2 + i, mimeType: 'image/png' })),
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
    ],
    bufferViews: parts.map(({ length }, i) => ({ buffer: 0, byteOffset: parts.slice(0, i).reduce((n, p) => n + p.length, 0), byteLength: length })),
    buffers: [{ byteLength: binary.length }],
  });
  json = json.padEnd(Math.ceil(json.length / 4) * 4);
  const file = Buffer.alloc(12 + 8 + json.length + 8 + binary.length);
  file.write('glTF', 0);
  file.writeUInt32LE(2, 4);
  file.writeUInt32LE(file.length, 8);
  file.writeUInt32LE(json.length, 12);
  file.write(`JSON${json}`, 16);
  file.writeUInt32LE(binary.length, 20 + json.length);
  file.write('BIN\0', 24 + json.length);
  binary.copy(file, 28 + json.length);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer;
}

describe('convertedPrints', () => {
  const loaded = async (generator: string, ...pictures: (Uint8Array | null)[]): Promise<THREE.Mesh[]> => {
    const loader = new GLTFLoader();
    loader.register(convertedPrints);
    loader.register(convertedPrints); // (whoever loads the next model says so again)
    loader.register(() => ({ name: 'no pictures', loadTexture: async () => new THREE.Texture() }));
    return meshesOf((await loader.parseAsync(modelFile(generator, pictures), '')).scene);
  };
  /** where each corner of each mesh is on its picture */
  const spots = (meshes: THREE.Mesh[]) => meshes.map((mesh) => [...mesh.geometry.getAttribute('uv').array]);

  it("turns the pictures of the converter's own files over, once, whoever shares them", async () => {
    const upright = [0, 1, 1, 0.75, 0.5, 0];
    expect(spots(await loaded(CONVERTER, null, null))).toEqual([upright, upright]);
  });

  it('knows a stud and a flame by sight, and has them do as in the original', async () => {
    const [red, stud, flame, other] = await loaded(CONVERTER, null, png(0xa6b4caef), png(0xf1cb2ef9), png(0x12345678));
    // the stud lies on the red triangle, and is red; the flame burns; the picture nobody knows is only a picture
    expect(stud.material).toMatchObject({ name: 'tex001', vertexColors: true });
    expect([...stud.geometry.getAttribute('color').array]).toEqual([1, 0, 0, 1, 0, 0, 1, 0, 0]);
    expect([red, stud, flame, other].map((mesh) => isFlame(mesh.material))).toEqual([false, false, true, false]);
    for (const { material } of [red, other]) expect(material).toMatchObject({ name: '', vertexColors: false });
  });

  it('leaves a file made in any other way as it is', async () => {
    const [stud] = await loaded('Khronos glTF Blender I/O v4.2.70', png(0xa6b4caef));
    expect(spots([stud])).toEqual([[0, 0, 1, 0.25, 0.5, 1]]);
    expect(stud.material).toMatchObject({ name: '', vertexColors: false });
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

  // a piece of King Leo's castle: battlements of grey bricks, a dark floor between them, and two torches
  const battlements = '/assets/props/buildings/oc6098-5.glb';
  it.skipIf(!hasGlb(battlements))("knows the studs and the flames in the game's own files (this machine only)", async () => {
    const worn = meshesOf(await loadGlb(battlements)).map((mesh) => mesh.material as THREE.Material);
    expect(worn.filter((m) => m.vertexColors).map((m) => m.name)).toContain('tex001');
    expect(worn.filter(isFlame)).toHaveLength(1);
  });
});
