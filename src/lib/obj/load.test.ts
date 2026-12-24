import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { isFlame } from '../flames';
import { meshesOf } from '../meshesOf';
import { PolishedMaterial } from '../polish';
import { loadObjMtl, loadObjOptionalMtl, propFinish } from './load';

// three's own two loaders, reading from `FILES` what they would fetch
const { FILES, asked } = vi.hoisted(() => ({ FILES: new Map<string, string>(), asked: [] as string[] }));
const fetched = vi.hoisted(() => async (url: string): Promise<string> => {
  asked.push(url);
  const text = FILES.get(url);
  if (text === undefined) throw new Error(`404 ${url}`);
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
// and a picture that knows where it would come from
THREE.DefaultLoadingManager.addHandler(/\.png$/, {
  load: (url: string) => Object.assign(new THREE.Texture(), { name: url }),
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
    const [plain, studs] = named(model, 'lower').material as THREE.MeshPhongMaterial[];
    expect(plain).toMatchObject({ isMeshPhongMaterial: true, name: 'pal021_s50t0', map: null });
    expect(studs.map!.name).toBe('/props/textures/spr001.png');
  });

  it('rejects where either is missing', async () => {
    FILES.delete('/props/bricks.obj');
    await expect(loadObjMtl('/props/', 'bricks')).rejects.toThrow('404 /props/bricks.obj');
    FILES.delete('/props/bricks.mtl');
    await expect(loadObjMtl('/props/', 'bricks')).rejects.toThrow('404 /props/bricks.mtl');
  });

  it('gives the studs of a part the colour of that part, and has no other say in it, even one that stands on them', async () => {
    const lower = named(await loadObjMtl('/props/', 'bricks', propFinish), 'lower');
    const studs = lower.geometry.groups.find((g) => g.materialIndex === 1)!;
    const colour = new THREE.Color().fromBufferAttribute(lower.geometry.getAttribute('color'), studs.start);
    expect(colour.toArray().map((n) => +n.toFixed(4))).toEqual([0.5, 0.2, 0]);
  });

  it('has a flame burn, each at a drawing of its own', async () => {
    const model = await loadObjMtl('/props/', 'fire', propFinish);
    const flames = ['flame', 'another'].map((name) => named(model, name));
    expect(flames.map((mesh) => [isFlame(mesh.material), mesh.geometry.getAttribute('flame').getW(0)])).toEqual([[true, 0], [true, 1]]);
  });

  it('polishes what is of metal in that very model, whatever finish it has asked for', async () => {
    // (the treasure in the chest is its part 5)
    FILES.set('/props/l473800.mtl', MTL).set('/props/l473800.obj', BRICKS.replace('o upper', 'o 005_treasure'));
    const chest = await loadObjMtl('/props/', 'l473800', propFinish);
    expect(named(chest, '005_treasure').material).toBeInstanceOf(PolishedMaterial);
    expect(named(chest, 'lower').material).toMatchObject([{ isMeshStandardMaterial: true }, { isMeshStandardMaterial: true }]);
  });

  it('gives each material its finish once, however many parts wear it', async () => {
    const made: string[] = [];
    const model = await loadObjMtl('/props/', 'fire', (material) => { made.push(material.name); return propFinish(material); });
    expect(made).toEqual(['tex010_s50t0']);
    expect(named(model, 'flame').material).toBe(named(model, 'another').material);
  });
});

describe('loadObjOptionalMtl', () => {
  it('has a model without colours where the MTL is missing, and none where the OBJ is', async () => {
    FILES.delete('/props/bricks.mtl');
    const bare = await loadObjOptionalMtl('/props/', 'bricks', propFinish);
    expect(asked).toEqual(['/props/bricks.mtl', '/props/bricks.obj']);
    expect(named(bare, 'upper').material).toMatchObject({ isMeshStandardMaterial: true, map: null });
    expect((named(bare, 'upper').material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xffffff);
    FILES.delete('/props/bricks.obj');
    expect(await loadObjOptionalMtl('/props/', 'bricks', propFinish)).toBeNull();
  });
});

describe('propFinish', () => {
  it("has the file's own numbers for a colour, as the same prop's .glb has them, and all else of it that can be seen", async () => {
    const model = await loadObjMtl('/props/', 'bricks', propFinish);
    const colour = (m: THREE.Material | THREE.Material[]) => (m as THREE.MeshStandardMaterial).color.toArray().map((n) => +n.toFixed(4));
    const upper = named(model, 'upper').material as THREE.MeshStandardMaterial;
    expect(colour(upper)).toEqual([0, 0.4, 0.1]);
    expect(upper).toMatchObject({ isMeshStandardMaterial: true, name: 'glit030_s50t0', transparent: true, opacity: 0.5, side: THREE.DoubleSide, metalness: 0 });
    const [, studs] = named(model, 'lower').material as THREE.MeshStandardMaterial[];
    expect(studs.map!.name).toBe('/props/textures/spr001.png');
    // as MTLLoader has it, a figure's colours: read as a screen's, they are darker
    const figure = named(await loadObjMtl('/props/', 'bricks'), 'upper').material;
    expect(colour(figure)).toEqual([0, 0.1329, 0.01]);
  });
});
