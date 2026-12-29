import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasFile, loadGlb, modelLoader } from '@/testing/assets';
import { isFlame } from './flames';
import { isTree } from './landscape';
import { meshesOf } from './meshesOf';
import { colourGlb, ownColours } from './modelColours';
import { putGlbRight } from './modelPoses';
import { loadObjMtl } from './obj/load';
import { PLASTIC } from './plastic';

vi.mock('./modelPoses', async (original) => {
  const real = await original<typeof import('./modelPoses')>();
  return { ...real, putGlbRight: vi.fn(real.putGlbRight) };
});
vi.mock('./modelColours', async (original) => {
  const real = await original<typeof import('./modelColours')>();
  return { ...real, colourGlb: vi.fn(real.colourGlb), ownColours: vi.fn(real.ownColours) };
});

const CONVERTER = 'knightskingdom gltf_writer.py';

/** what a PNG file ends with: the checksum of its data, and a closing part */
const png = (checksum: number): Uint8Array => {
  const end = Buffer.alloc(24);
  end.writeUInt32BE(checksum, 8);
  return end.fill('IEND', 16, 20);
};

/** A model file (.glb) signed `generator`: a triangle in a mesh for each of `pictures`, in a material that wears it (or
 *  none), all of which share where their corners are, and where on their pictures. (Of a colour, too: 0.5 red.) */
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
    materials: pictures.map((p) => ({ pbrMetallicRoughness: { baseColorFactor: [0.5, 0, 0, 1], ...(p && { baseColorTexture: { index: files.indexOf(p) } }) } })),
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

describe('ModelLoader', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  const loaded = async (generator: string, ...pictures: (Uint8Array | null)[]): Promise<THREE.Mesh[]> => {
    vi.spyOn(THREE.FileLoader.prototype, 'load').mockImplementation((_, onLoad) => onLoad?.(modelFile(generator, pictures)));
    return meshesOf((await modelLoader().loadAsync('/assets/props/three.glb')).scene);
  };
  /** where each corner of each mesh is on its picture */
  const spots = (meshes: THREE.Mesh[]) => meshes.map((mesh) => [...mesh.geometry.getAttribute('uv').array]);

  it("turns the pictures of the converter's own files over, once, whoever shares them", async () => {
    const upright = [0, 1, 1, 0.75, 0.5, 0];
    expect(spots(await loaded(CONVERTER, null, null))).toEqual([upright, upright]);
  });

  it('knows a stud and a flame by sight, and has them do as in the original', async () => {
    const [red, stud, flame, other] = await loaded(CONVERTER, null, png(0xa6b4caef), png(0xf1cb2ef9), png(0x12345678));
    // the stud lies on the red triangle, and is as red; the flame burns; the picture nobody knows is only a picture
    expect(stud.material).toMatchObject({ name: 'tex001', vertexColors: true });
    const [r] = (red.material as THREE.MeshStandardMaterial).color.toArray();
    expect([...stud.geometry.getAttribute('color').array]).toEqual([r, 0, 0, r, 0, 0, r, 0, 0].map((v) => expect.closeTo(v, 6)));
    expect([red, stud, flame, other].map((mesh) => isFlame(mesh.material))).toEqual([false, false, true, false]);
    for (const { material } of [red, other]) expect(material).toMatchObject({ name: '', vertexColors: false });
  });

  it('has the right colours before the studs take theirs from them', async () => {
    vi.mocked(ownColours).mockImplementationOnce(async (_, wearing) => {
      for (const material of wearing(0, '')) (material as THREE.MeshStandardMaterial).color.set('#20a015');
    });
    const [, stud] = await loaded(CONVERTER, null, png(0xa6b4caef));
    // (as they are given, too: the colours of the file itself are turned into the screen's before)
    expect(new THREE.Color().fromBufferAttribute(stud.geometry.getAttribute('color'), 0).getHexString()).toBe('20a015');
  });

  it('gives three toy figures their faces back, in place of the pictures that have their old numbers by now', async () => {
    const heads = await loaded(CONVERTER, png(0xf2c4bda8), png(0xb4736a8c), png(0xf2ca5649), png(0xf6173855));
    expect(heads.map(({ material }) => (material as THREE.Material).name)).toEqual(['tex116', 'tex116', 'tex115', 'tex111']);
  });

  it("cuts the bull's flag along its flames, and the lion's banner to a shield", async () => {
    const [flag, banner, other] = (await loaded(CONVERTER, png(0x0eea5568), png(0x7bcae66f), png(0x12345678))).map(({ material }) => material as THREE.Material);
    expect([flag, banner, other].map(({ name, alphaTest }) => [name, alphaTest])).toEqual([['tex091', 0.5], ['tex085', 0.5], ['', 0]]);
  });

  it("has its colours as strong as on the original's screen, on plastic: the file gives them as if for the strength of light", async () => {
    const [plain, printed] = await loaded(CONVERTER, null, png(0x12345678));
    for (const { material } of [plain, printed]) {
      expect(material).toMatchObject({ isMeshStandardMaterial: true, ...PLASTIC });
      expect((material as THREE.MeshStandardMaterial).color.getHex(THREE.SRGBColorSpace)).toBe(0x800000);
    }
  });

  it('has no shine on the land, and trees that are trees', async () => {
    const [brick, grass, tree] = await loaded(CONVERTER, null, png(0xdd1c3c65), png(0x2d45e6f4));
    expect([brick, grass, tree].map(({ material }) => (material as THREE.Material).type)).toEqual(['MeshStandardMaterial', 'MeshLambertMaterial', 'MeshLambertMaterial']);
    expect([brick, grass, tree].map(({ material }) => isTree(material))).toEqual([false, false, true]);
  });

  it('is shaded round where it is round: every mesh of it has the ways its corners are lit', async () => {
    for (const mesh of await loaded(CONVERTER, null, png(0xa6b4caef))) {
      expect([...mesh.geometry.getAttribute('normal').array].map(Math.abs)).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    }
  });

  it('casts shadows and catches them, whoever draws it, but for its fire', async () => {
    const meshes = await loaded(CONVERTER, null, png(0xa6b4caef), png(0xf1cb2ef9));
    expect(meshes.map(({ castShadow, receiveShadow }) => [castShadow, receiveShadow])).toEqual([[true, true], [true, true], [false, true]]);
  });

  it('has the parts put right, and the metals polished, that this very model has', async () => {
    const meshes = await loaded(CONVERTER, null, null);
    for (const step of [putGlbRight, colourGlb]) expect(step).toHaveBeenLastCalledWith('three', meshes);
  });

  it('leaves a file made in any other way as it is', async () => {
    const [stud] = await loaded('Khronos glTF Blender I/O v4.2.70', png(0xa6b4caef));
    expect(spots([stud])).toEqual([[0, 0, 1, 0.25, 0.5, 1]]);
    expect(stud.material).toMatchObject({ name: '', vertexColors: false, color: { r: 0.5, g: 0, b: 0 } });
  });

  it('says so when a file cannot be finished, and gives it to nobody half done', async () => {
    vi.mocked(putGlbRight).mockRejectedValueOnce(new Error('no table'));
    await expect(loaded(CONVERTER, null)).rejects.toThrow('no table');
  });

  // King Leo's horse, which the game has both ways: its bridle is a picture
  const glb = '/assets/props/creatures/l7339200.glb', rigs = '/assets/props/objrig/';
  it.skipIf(!hasFile(glb) || !hasFile(`${rigs}l7339200.obj`))('has them as the OBJ files do, which count from the lower edge up (this machine only)', async () => {
    /** each corner of the model, and where it is on its picture from the upper edge down */
    const corners = (root: THREE.Object3D, down: (v: number) => number): string[] => meshesOf(root).flatMap((mesh) => {
      const { position, uv } = mesh.geometry.attributes;
      return uv ? Array.from({ length: uv.count }, (_, i) => [
        position.getX(i), position.getY(i), position.getZ(i), uv.getX(i), Math.fround(down(uv.getY(i))),
      ].map((n) => n + 0).join(' ')) : [];
    });
    const wanted = new Set(corners(await loadObjMtl(rigs, 'l7339200'), (v) => 1 - v));
    const found = corners(await loadGlb(glb), (v) => v);
    expect(found.length).toBeGreaterThan(100);
    expect(found.filter((corner) => !wanted.has(corner))).toEqual([]);
  });

  // a piece of King Leo's castle: battlements of grey bricks, a dark floor between them, and two torches
  const battlements = '/assets/props/buildings/oc6098-5.glb';
  it.skipIf(!hasFile(battlements))("knows the studs and the flames in the game's own files (this machine only)", async () => {
    const worn = meshesOf(await loadGlb(battlements)).map((mesh) => mesh.material as THREE.Material);
    expect(worn.filter((m) => m.vertexColors).map((m) => m.name)).toContain('tex001');
    expect(worn.filter(isFlame)).toHaveLength(1);
  });
});
