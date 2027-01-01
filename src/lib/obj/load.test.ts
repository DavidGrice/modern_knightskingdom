import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { isFlame } from '../flames';
import { meshesOf } from '../meshesOf';
import { PLASTIC } from '../plastic';
import { PolishedMaterial } from '../polish';
import { loadObjMtl, loadObjOptionalMtl } from './load';

// three's own two loaders, reading from `FILES` what they would fetch
const { FILES, asked } = vi.hoisted(() => ({ FILES: new Map<string, string>(), asked: [] as string[] }));
const fetched = vi.hoisted(() => async (url: string): Promise<string> => {
  asked.push(url);
  const text = FILES.get(url);
  if (text === undefined) throw Object.assign(new Error(`404 ${url}`), { response: { status: 404 } });
  return text;
});
vi.mock('three/examples/jsm/loaders/MTLLoader.js', async (original) => {
  const { MTLLoader } = await original<typeof import('three/examples/jsm/loaders/MTLLoader.js')>();
  return { MTLLoader: class extends MTLLoader { override loadAsync = async (file: string) => this.parse(await fetched(this.path + file), this.path); } };
});
vi.mock('three/examples/jsm/loaders/OBJLoader.js', async (original) => {
  const { OBJLoader } = await original<typeof import('three/examples/jsm/loaders/OBJLoader.js')>();
  return { OBJLoader: class extends OBJLoader { override loadAsync = async (file: string) => this.parse(await fetched(this.path + file)); } };
});
// and pictures, black but for one red spot, that know where they would come from. They come later than all the rest: some never do
THREE.DefaultLoadingManager.addHandler(/\.png$/, {
  load: (url: string, onLoad: () => void, _: unknown, onError: () => void) => {
    const picture = Object.assign(new THREE.Texture(), { name: url });
    setTimeout(() => {
      if (url.includes('spr404')) return onError();
      picture.image = { data: new Uint8Array([0, 0, 0, 255, 255, 0, 0, 255]), width: 2, height: 1 };
      onLoad();
    }, 5);
    return picture;
  },
} as unknown as THREE.Loader);

const MTL = `
newmtl pal021_s50t0
Kd 0.5 0.2 0
newmtl glit030_s50t0
Kd 0 0.4 0.1
d 0.5
newmtl tex001_s50t0
Kd 1 1 1
map_Kd textures/spr001.png
newmtl tex010_s50t0
Kd 1 1 1
map_Kd textures/spr010.png
`;
/** Two bricks, one on the other. Of the lower one only its front is in the file, and its studs lie a little over it. */
const BRICKS = `
v 0 0 0
v 8 0 0
v 8 -8 0
v 0 -8 0
v 8 -8 8
v 0 -8 8
v 8 -16 0
v 0 -16 0
v 8 -16 8
v 0 -16 8
v 8 -7.9 0
v 0 -7.9 0
vt 0 0
vt 1 0
vt 1 1
vt 0 1
o lower
usemtl pal021_s50t0
f 1 2 11 12
usemtl tex001_s50t0
f 4/1 3/2 5/3 6/4
o upper
usemtl glit030_s50t0
f 4 3 7 8
f 6 5 9 10
f 3 5 9 7
f 4 6 10 8
`;
const FLAME = `
v 0 0 0
v 8 0 0
v 8 -25 0
v 0 -25 0
vt 0 0
vt 0.03 0
vt 0.03 0.75
vt 0 0.75
o flame
usemtl tex010_s50t0
f 1/1 2/2 3/3 4/4
o another
usemtl tex010_s50t0
f 1/1 2/2 3/3 4/4
`;

beforeEach(() => {
  asked.length = 0;
  FILES.clear();
  FILES.set('/props/bricks.mtl', MTL).set('/props/bricks.obj', BRICKS).set('/props/fire.mtl', MTL).set('/props/fire.obj', FLAME);
});
const named = (model: THREE.Group | null, name: string) => meshesOf(model!).find((m) => m.name === name)!;

describe('loadObjMtl', () => {
  it('reads the MTL, then the OBJ, and has the pictures from beside them', async () => {
    const model = await loadObjMtl('/props/', 'bricks');
    expect(asked).toEqual(['/props/bricks.mtl', '/props/bricks.obj']);
    const [plain, studs] = named(model, 'lower').material as THREE.MeshStandardMaterial[];
    expect(plain).toMatchObject({ name: 'pal021_s50t0', map: null });
    expect(studs.map!.name).toBe('/props/textures/spr001.png');
  });

  it('comes with its pictures on it, and without one that is missing', async () => {
    FILES.set('/props/bricks.mtl', MTL.replace('\nd 0.5', '\nmap_Kd textures/spr404.png'));
    const model = await loadObjMtl('/props/', 'bricks'), [, studs] = named(model, 'lower').material as THREE.MeshStandardMaterial[];
    expect(studs.map!.image).toMatchObject({ width: 2 });
    expect((named(model, 'upper').material as THREE.MeshStandardMaterial).map!.image).toBeFalsy();
  });

  it("cuts the bull's flag along its flames", async () => {
    FILES.set('/props/bricks.mtl', MTL.replace('tex001_', 'tex091_')).set('/props/bricks.obj', BRICKS.replace('tex001_', 'tex091_'));
    const [, flag] = named(await loadObjMtl('/props/', 'bricks'), 'lower').material as THREE.MeshStandardMaterial[];
    expect(flag.alphaTest).toBe(0.5);
    expect([...flag.map!.image.data]).toEqual([255, 0, 0, 0, 255, 0, 0, 255]);
  });

  it('rejects where either is missing', async () => {
    FILES.delete('/props/bricks.obj');
    await expect(loadObjMtl('/props/', 'bricks')).rejects.toThrow('404 /props/bricks.obj');
    FILES.delete('/props/bricks.mtl');
    await expect(loadObjMtl('/props/', 'bricks')).rejects.toThrow('404 /props/bricks.mtl');
  });

  it('gives the studs of a part the colour of that part, and has no other say in it, even one that stands on them', async () => {
    const lower = named(await loadObjMtl('/props/', 'bricks'), 'lower');
    const studs = lower.geometry.groups.find((g) => g.materialIndex === 1)!;
    const colour = new THREE.Color().fromBufferAttribute(lower.geometry.getAttribute('color'), studs.start);
    expect(colour.getHexString()).toBe('803300');
  });

  it('and that is the colour the part has in the original, not the one its file has', async () => {
    FILES.set('/props/l243500.mtl', MTL.replace('pal021', 'pal026')).set('/props/l243500.obj', BRICKS.replaceAll('pal021', 'pal026'));
    const lower = named(await loadObjMtl('/props/', 'l243500'), 'lower'), studs = lower.geometry.groups.find((g) => g.materialIndex === 1)!;
    const colour = new THREE.Color().fromBufferAttribute(lower.geometry.getAttribute('color'), studs.start);
    expect([colour, (lower.material as THREE.MeshStandardMaterial[])[0].color].map((one) => one.getHexString())).toEqual(['00169e', '00169e']);
  });

  it('has a flame burn, each at a drawing of its own', async () => {
    const model = await loadObjMtl('/props/', 'fire');
    const flames = ['flame', 'another'].map((name) => named(model, name));
    expect(flames.map((mesh) => [isFlame(mesh.material), mesh.geometry.getAttribute('flame').getW(0)])).toEqual([[true, 0], [true, 1]]);
  });

  it('polishes what is of metal in that very model', async () => {
    // (the treasure in the chest is its part 5)
    FILES.set('/props/l473800.mtl', MTL).set('/props/l473800.obj', BRICKS.replace('o upper', 'o 005_treasure'));
    const chest = await loadObjMtl('/props/', 'l473800');
    expect(named(chest, '005_treasure').material).toBeInstanceOf(PolishedMaterial);
    expect(named(chest, 'lower').material).toMatchObject([{ isMeshStandardMaterial: true }, { isMeshStandardMaterial: true }]);
  });

  it('has it of plastic, in the colours that the file has for a screen, and all else of them that can be seen', async () => {
    const model = await loadObjMtl('/props/', 'bricks'), upper = named(model, 'upper').material as THREE.MeshStandardMaterial;
    expect(upper.color.getHexString()).toBe('00661a');
    expect(upper).toMatchObject({ ...PLASTIC, name: 'glit030_s50t0', transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    // (its materials, too, are as few as in its file)
    const flames = await loadObjMtl('/props/', 'fire');
    expect(named(flames, 'flame').material).toBe(named(flames, 'another').material);
  });

  it('shades what is round in a part as round, and no part into the next', async () => {
    // three faces, one after the other, each bent from the last by less than a sharp edge is; the third is another part's
    FILES.set('/props/bent.mtl', MTL).set('/props/bent.obj', `
v 0 0 0
v 8 0 0
v 0 -8 0
v 8 -8 0
v 0 -14 5
v 8 -14 5
v 0 -16 13
v 8 -16 13
usemtl pal021_s50t0
o two
f 1 2 4 3
f 3 4 6 5
o third
f 5 6 8 7
`);
    const model = await loadObjMtl('/props/', 'bent'), triangle = new THREE.Triangle(), way = new THREE.Vector3();
    /** by how many degrees each corner is lit from another way than its own facet faces */
    const bent = ({ geometry: { attributes: { position, normal } } }: THREE.Mesh) => Array.from({ length: position.count }, (_, i) => {
      triangle.setFromAttributeAndIndices(position, i - i % 3, i - i % 3 + 1, i - i % 3 + 2).getNormal(way);
      return Math.round(THREE.MathUtils.radToDeg(way.angleTo(new THREE.Vector3().fromBufferAttribute(normal, i))));
    });
    expect(bent(named(model, 'two'))).toEqual([0, 0, 20, 0, 20, 20, 20, 20, 0, 20, 0, 0]);
    expect(bent(named(model, 'third'))).toEqual([0, 0, 0, 0, 0, 0]);
  });
});

describe('loadObjOptionalMtl', () => {
  it('has a model without colours where the MTL is missing, and none where the OBJ is', async () => {
    FILES.delete('/props/bricks.mtl');
    const bare = await loadObjOptionalMtl('/props/', 'bricks');
    expect(asked).toEqual(['/props/bricks.mtl', '/props/bricks.obj']);
    expect(named(bare, 'upper').material).toMatchObject({ isMeshStandardMaterial: true, map: null });
    expect((named(bare, 'upper').material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xffffff);
    FILES.delete('/props/bricks.obj');
    expect(await loadObjOptionalMtl('/props/', 'bricks')).toBeNull();
  });
});

