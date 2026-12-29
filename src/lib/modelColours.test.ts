import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { materialsOf, meshesOf } from './meshesOf';
import { colourGlb, colourObj, ownColours } from './modelColours';
import generated from './modelColours.generated.json';
import { pictureOn } from './modelPictures';
import { GlassMaterial, isGlass } from './glass';
import { GOLD, PolishedMaterial, SILVER } from './polish';
import { loadDonor } from './rig/donors';
import { UNIT } from './scale';
import figures from './rig/figures.generated.json';

type Runs = readonly (readonly number[])[]; // [part or mesh, the first of its triangles, how many]
const table = generated as unknown as Record<string, {
  under?: Record<string, { parts?: Runs; runs?: Runs }>; metal?: Record<string, { parts?: readonly number[]; runs?: Runs }>;
  glass?: Record<number, string>; gems?: { cut: boolean; parts?: number[]; meshes?: number[] }[];
  bare?: { mesh?: number; runs?: Runs; parts?: number[]; like: number; uv?: number[] }[]; own?: Record<number, [string, string]>;
}>;
const metalsOf = (name: string) => Object.entries(table[name].metal ?? {}).map(([hex, { parts = [], runs = [] }]) => ({ metal: `#${hex}`, parts, runs }));

/** as many parts as the table speaks of, each of 700 triangles in one plain and one printed material */
function partsOf(name: string): THREE.Mesh[] {
  const printed = Object.values(table[name].under ?? {}).flatMap(({ parts = [] }) => parts).map(([part]) => part);
  return [...new Set([...printed, ...metalsOf(name).flatMap(({ parts }) => parts)])].map((number) => {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 700), 3));
    const part = new THREE.Mesh(geometry, [new THREE.MeshPhongMaterial(), new THREE.MeshPhongMaterial({ map: new THREE.Texture() })]);
    return Object.assign(part, { name: `${String(number).padStart(3, '0')}_shape` });
  });
}
const colourOf = (part: THREE.Mesh, triangle: number) => (
  new THREE.Color().fromBufferAttribute(part.geometry.getAttribute('color'), 3 * triangle).getHexString()
);
const metalOf = ({ material }: THREE.Mesh) => (material instanceof PolishedMaterial ? `#${material.color.getHexString()}` : null);

describe('the colours that our files of a figure leave out', () => {
  it('are those under its pictures, facet by facet, and nothing else is tinted', async () => {
    const parts = partsOf('minifigkingleo01'), chest = parts.find((part) => part.name.startsWith('022'))!;
    await colourObj('minifigkingleo01', parts);
    // four triangles of the chest have the King's arms on them, on pale grey
    expect([15, 16, 19, 20].map((triangle) => colourOf(chest, triangle))).toEqual(['ffffff', 'd0d0d0', 'd0d0d0', 'ffffff']);
    expect(materialsOf(chest)).toMatchObject([{ map: null, vertexColors: false }, { vertexColors: true }]);
  });

  it("and the metals: the King's crown is gold, his great sword and Cedric's are silver, and that is all there is", async () => {
    const parts = partsOf('minifigkingleo01');
    await colourObj('minifigkingleo01', parts);
    expect(parts.filter(metalOf).map((part) => [part.name, metalOf(part)])).toEqual([['027_shape', GOLD], ['037_shape', SILVER]]);
    expect(Object.keys(figures).flatMap((name) => metalsOf(name).map(({ metal, parts: those }) => [name, ...those, metal]))).toEqual([
      ['minifigcedricbull01', 36, SILVER], ['minifigkingleo00', 23, GOLD], ['minifigkingleo01', 27, GOLD], ['minifigkingleo01', 37, SILVER],
    ]);
  });

  it('are known of every figure, and a model that the original does nothing more with is left as it is', async () => {
    expect(Object.keys(figures).filter((name) => !table[name]?.under)).toEqual([]);
    const bricks = partsOf('minifigskeleton00');
    await colourObj('oc6096-5', bricks);
    expect(bricks[0].geometry.getAttribute('color')).toBeUndefined();
  });

  it.skipIf(!hasFile('/assets/minifigs/minifigkingleo01.obj'))('lie under every picture there is on any of them (this machine only)', async () => {
    for (const name of Object.keys(figures)) {
      const { parts } = await loadDonor(name as keyof typeof figures);
      for (const [number, part] of parts) {
        const { groups } = part.geometry, materials = materialsOf(part), all = [{ start: 0, count: part.geometry.getAttribute('position').count, materialIndex: 0 }];
        for (const { start, count, materialIndex = 0 } of Array.isArray(part.material) ? groups : all) {
          if (pictureOn(materials[materialIndex]) === null) continue;
          const tints = new Set(Array.from({ length: count / 3 }, (_, i) => colourOf(part, start / 3 + i)));
          expect(tints, `${name} ${number}`).not.toContain('ffffff');
        }
      }
    }
  });
});

describe('the metals in a model file', () => {
  /** each triangle `mesh` has, as its nine numbers in one word */
  const trianglesOf = ({ geometry }: THREE.Mesh): string[] => {
    const { array } = geometry.getAttribute('position');
    return Array.from({ length: array.length / 9 }, (_, t) => array.slice(9 * t, 9 * t + 9).join());
  };
  const within = (runs: Runs, mesh: number, triangle: number) => runs.some(([of, first, count]) => of === mesh && triangle >= first && triangle < first + count);

  /** a model with the metals of `name` in its meshes, each of which has seven triangles more, and no two are alike */
  function modelOf(name: string): { root: THREE.Group; meshes: THREE.Mesh[] } {
    const { under = {}, glass = {} } = table[name] ?? {}, root = new THREE.Group();
    const runs = [...metalsOf(name).flatMap((metal) => metal.runs), ...Object.values(under).flatMap(({ runs: those = [] }) => those), ...Object.keys(glass).map((mesh) => [Number(mesh), 0, 1])];
    const meshes = Array.from({ length: Math.max(...runs.map(([mesh]) => mesh)) + 1 }, (_, i) => {
      const many = Math.max(0, ...runs.filter(([mesh]) => mesh === i).map(([, first, count]) => first + count)) + 7;
      const corners = Array.from({ length: many }, (__, t) => [t, 0, i, t + 1, 0, i, t, 1, i]).flat();
      const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(corners.map((_, k) => [0.6, 0, 0.8][k % 3]), 3));
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
      mesh.position.set(0, 0, 50); // where the file has it
      return mesh;
    });
    if (meshes.length) root.add(...meshes);
    return { root, meshes };
  }

  it('are drawn as metal where they are, each in a mesh of its own, and not as plastic any more', async () => {
    const { root, meshes } = modelOf('challenge-1'), before = meshes.map(trianglesOf);
    await colourGlb('challenge-1', meshes);
    const added = root.children.slice(meshes.length) as THREE.Mesh[];
    expect(added.map(metalOf)).toEqual([SILVER, GOLD]);
    for (const [k, { runs }] of metalsOf('challenge-1').entries()) {
      expect(trianglesOf(added[k])).toEqual(runs.flatMap(([mesh, first, count]) => before[mesh].slice(first, first + count)));
      expect(added[k].position.z).toBe(50);
      expect(new THREE.Vector3().fromBufferAttribute(added[k].geometry.getAttribute('normal'), 5)).toMatchObject({ x: Math.fround(0.6), y: 0, z: Math.fround(0.8) });
    }
    // every other triangle is where it was, and has its number still
    const all = metalsOf('challenge-1').flatMap(({ runs }) => runs);
    for (const [i, mesh] of meshes.entries()) {
      expect(metalOf(mesh)).toBeNull();
      expect(trianglesOf(mesh)).toEqual(before[i].map((triangle, t) => {
        const corner = triangle.split(',').slice(0, 3);
        return within(all, i, t) ? [...corner, ...corner, ...corner].join() : triangle;
      }));
    }
  });

  it('are nothing to a model that has none', async () => {
    const { root, meshes } = modelOf('oc6032b4'), before = meshes.map(trianglesOf);
    await colourGlb('oc6096-5', meshes);
    expect(root.children).toEqual(meshes);
    expect(meshes.map(trianglesOf)).toEqual(before);
  });

  const king = '/assets/minifigs/minifigkingleo01.obj', files = {
    '/assets/props/buildings/oc6032b4.glb': { swords: 1, crowns: 0 },
    '/assets/props/buildings/oc6098-1.glb': { swords: 2, crowns: 0 }, // the gatehouse, one to either side of its road
    '/assets/worlds/challenge-1.glb': { swords: 4, crowns: 1 }, // where a toy King stands about
    '/assets/worlds/template-01.glb': { swords: 2, crowns: 0 }, // where the game leaves him out
  };
  it.skipIf(![king, ...Object.keys(files)].every(hasFile))("are the great swords and the King's crown in the game's own files (this machine only)", async () => {
    /** how much metal there is to see of so many triangles */
    const areaOf = ({ geometry }: THREE.Mesh, first: number, count: number): number => {
      const triangle = new THREE.Triangle(), corner = (t: number, k: number) => 3 * (first + t) + k;
      return Array.from({ length: count }, (_, t) => triangle.setFromAttributeAndIndices(geometry.getAttribute('position'), corner(t, 0), corner(t, 1), corner(t, 2)).getArea())
        .reduce((sum, area) => sum + area, 0);
    };
    const { parts } = await loadDonor('minifigkingleo01'), [crown, sword] = [27, 37].map((number) => parts.get(number)!);
    const sizeOf = ({ geometry }: THREE.Mesh) => geometry.getAttribute('position').count / 3;
    for (const [url, { swords, crowns }] of Object.entries(files)) {
      const [silver, gold] = meshesOf(await loadGlb(url)).filter(metalOf);
      for (const [mesh, thing, many] of [[silver, sword, swords], [gold, crown, crowns]] as const) {
        for (let i = 0; i < many; i++) expect(UNIT ** 2 * areaOf(mesh, i * sizeOf(thing), sizeOf(thing)), url).toBeCloseTo(areaOf(thing, 0, sizeOf(thing)), 3);
      }
      expect(gold ? sizeOf(gold) : 0, url).toBe(crowns * sizeOf(crown));
    }
  });
});

describe('the colours that our files have wrong', () => {
  const colours = async (name: string, materials: THREE.MeshStandardMaterial[], ofWhich: 'mesh' | 'name') => {
    await ownColours(name, (mesh, called) => (ofWhich === 'mesh' ? [materials[mesh]] : materials.filter((material) => material.name === called)));
    return materials.map(({ color }) => color.getHexString());
  };
  const plain = (name = '') => new THREE.MeshStandardMaterial({ name, color: '#151086' });

  it('are those of the original: the grass beside the road at the second challenge is green, and no navy blue', async () => {
    const drawn = await colours('challenge-2', Array.from({ length: 45 }, () => plain()), 'mesh');
    expect(drawn.flatMap((hex, i) => (hex === '151086' ? [] : [[i, hex]]))).toEqual([[43, '20a015']]);
  });

  it('are told by their names in an .obj file, and a model that has none wrong keeps its own', async () => {
    expect(await colours('l347100', [plain('glit030_s50t0'), plain('pal030_s50t0')], 'name')).toEqual(['151086', '006c13']);
    expect(await colours('l347200', [plain('pal030_s50t0')], 'name')).toEqual(['151086']);
  });

  it('are found in every model that has some in sight', () => {
    expect(table['challenge-3'].own).toEqual({ 32: ['pal028', '20a015'] });
    expect(table['challenge-5'].own).toEqual({ 41: ['pal030_s50t0', '006c13'], 42: ['pal026_s50t0', '00169e'] });
    expect(table['challenge-6'].own).toEqual({ 31: ['pal030_s50t0', '006c13'], 32: ['pal026_s50t0', '00169e'] });
  });

  it('are not under the water either: it is blue in both of the worlds that have some', () => {
    const waters = { 'template-03': 25, 'template-06': 68 };
    for (const [name, water] of Object.entries(waters)) {
      const tints = Object.entries(table[name].under!).filter(([, { runs = [] }]) => runs.some(([mesh]) => mesh === water)).map(([hex]) => new THREE.Color(`#${hex}`));
      expect(tints, name).toHaveLength(1);
      expect(tints[0].b, name).toBeGreaterThan(Math.max(tints[0].r, tints[0].g));
    }
  });
});

describe('what is printed, seen through or bare on a model', () => {
  /** a mesh of so many triangles, each corner one farther along than the last */
  const meshOf = (triangles: number, material: THREE.MeshStandardMaterialParameters & { name?: string } = {}): THREE.Mesh => {
    const corners = Float32Array.from({ length: 9 * triangles }, (_, i) => i);
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(corners, 3)).setAttribute('normal', new THREE.BufferAttribute(corners.slice(), 3));
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial(material));
  };
  const picture = new THREE.Texture();
  /** as many meshes as there are in the model file of this name, each of 300 triangles that wear a picture */
  const meshesFor = (count: number) => Array.from({ length: count }, () => meshOf(300, { map: picture }));

  it("is dimmed by the colour of the brick it is printed on: a mural in a model file by its pale grey", async () => {
    const [[hex, { runs }]] = Object.entries(table.l7339200.under!), [[mesh, first, count]] = runs!, meshes = meshesFor(4);
    await colourGlb('l7339200', meshes);
    expect([hex, count]).toEqual(['d0d0d0', 229]); // a horse's head, with its harness
    expect([first, first + count - 1, first + count].map((triangle) => colourOf(meshes[mesh], triangle))).toEqual(['d0d0d0', 'd0d0d0', 'ffffff']);
    expect(meshes.map(({ material }) => (material as THREE.Material).vertexColors)).toEqual([false, false, true, false]);
  });

  it('has the colour of the bricks that it is printed on: a bush is green, a lattice and the bats of a banner are black', () => {
    expect(['l606400', '02_l3004500', 'l3010301'].map((name) => Object.keys(table[name].under!))).toEqual([['006c13'], ['101010'], ['101010']]);
  });

  it('blends if it is glass, under the name it has in the other files, and shines if it is a jewel', async () => {
    const meshes = meshesFor(40);
    await colourGlb('oc6095-1', meshes);
    const glass = meshes.map(({ material }) => material as THREE.Material).filter(isGlass);
    expect(glass.map(({ name, isJewel }) => [name, isJewel])).toEqual([
      ['glit015_s50t64', false], ['tex001_s50t64', false], ['tex084_s50t64', false], ['glit110_s50t0', true], ['glit111_s50t0', true],
    ]);
  });

  it('is the same in an .obj file: the pane of a window is glass there, and its frame is not', async () => {
    const [frame, pane] = ['glit018_s50t0', 'glit114_s50t0'].map((name) => new THREE.MeshStandardMaterial({ name }));
    const parts = [Object.assign(meshOf(3), { name: '004_shape', material: [frame, pane] }), Object.assign(meshOf(3), { name: '005_shape', material: pane })];
    await colourObj('14_l453201', parts);
    expect(materialsOf(parts[0]).map(isGlass)).toEqual([false, true]);
    expect(parts[1].material).toBe(materialsOf(parts[0])[1]); // one of it is enough
  });

  it('is no jewel but the part that is one', async () => {
    const green = new THREE.MeshStandardMaterial({ name: 'glit110_s50t0' }), [plate, jewel] = [70, 62].map((number) => Object.assign(meshOf(1), { name: `${number}_shape`, material: green }));
    await colourObj('oc6095-1', [plate, jewel, ...[22].map((number) => Object.assign(meshOf(60), { name: `${number}_shape` }))]);
    expect([plate, jewel].map(({ material }) => (material as unknown as GlassMaterial).isJewel)).toEqual([false, true]);
  });

  it('wears what is round it if the original forgot it: the grass of the hill, and the coat of the horse', async () => {
    const [{ mesh = NaN, like, uv }] = table['template-08'].bare!, hill = meshesFor(8);
    await colourGlb('template-08', hill);
    expect(hill[mesh].material).toBe(hill[like].material);
    const lies = hill[mesh].geometry.getAttribute('uv');
    // (counted from the upper edge down)
    expect([lies.count, lies.getX(0), lies.getY(0)]).toEqual([uv!.length / 2, Math.fround(uv![0]), Math.fround(1 - uv![1])]);

    const [head, coat] = [['glit034_s50t0', '#d0d0d0'], ['glit074_s50t0', '#5c3b1b']].map(([name, color]) => new THREE.MeshStandardMaterial({ name, color }));
    await colourObj('l7339200', [Object.assign(meshOf(300), { name: '039_shape', material: [head, new THREE.MeshStandardMaterial({ map: picture })] }), Object.assign(meshOf(1), { name: '012_shape', material: coat })]);
    expect(head.color.getHexString()).toBe('5c3b1b');
  });

  it("wears it in that one part only if others wear the first for good: the neck of the merchant's black horse", async () => {
    const [{ runs, like }] = table.oc6095b3.bare!, [[mesh, first, count]] = runs!, meshes = meshesFor(11), team = new THREE.Group().add(...meshes);
    const patch = [...meshes[mesh].geometry.getAttribute('position').array].slice(9 * first, 9 * (first + count));
    await colourGlb('oc6095b3', meshes);
    const [added, ...more] = team.children.slice(meshes.length) as THREE.Mesh[];
    expect([more, added.material === meshes[like].material, meshes[mesh].material === added.material]).toEqual([[], true, false]);
    expect([...added.geometry.getAttribute('position').array]).toEqual(patch);

    const [white, black] = [['glit034_s50t0', '#d0d0d0'], ['glit038_s50t0', '#101010']].map(([name, color]) => new THREE.MeshStandardMaterial({ name, color }));
    const parts = [53, 95, 7].map((number) => Object.assign(meshOf(300), { name: `${number}_shape`, material: [white, black] as THREE.Material[] }));
    await colourObj('oc6095b3', parts);
    expect(parts.map(({ material }) => (material as THREE.Material[]).map(({ name }) => name))).toEqual([
      ['glit038_s50t0', 'glit038_s50t0'], ['glit034_s50t0', 'glit038_s50t0'], ['glit034_s50t0', 'glit038_s50t0'],
    ]);
    expect(white.color.getHexString()).toBe('d0d0d0'); // (or the white horse beside it were black)
    expect(table['template-01'].bare![1]).toEqual({ runs: [[12, 300, 3]], like: 4 }); // the horse before the King's cart
  });

  it('is black in no part that shares a dimmed picture with another', async () => {
    const shared = new THREE.MeshStandardMaterial({ map: picture });
    const parts = [39, 12].map((number) => Object.assign(meshOf(300, {}), { name: `0${number}_shape`, material: shared }));
    const named = ['glit034_s50t0', 'glit074_s50t0'].map((name) => Object.assign(meshOf(1, { name }), { name: '099_shape' }));
    await colourObj('l7339200', [...parts, ...named]);
    expect(shared.vertexColors).toBe(true);
    expect(colourOf(parts[1], 0)).toBe('ffffff');
  });

  const files = { '/assets/props/windows_doors/14_l453201.glb': 1, '/assets/props/castle_accessories/00_l3015300.glb': 1, '/assets/worlds/template-01.glb': 5, '/assets/worlds/template-06.glb': 5 };
  it.skipIf(!Object.keys(files).every(hasFile))("is found in the game's own files, wound so that its back is what one sees from outside (this machine only)", async () => {
    for (const [url, many] of Object.entries(files)) {
      const glass = meshesOf(await loadGlb(url)).filter(({ material }) => isGlass(material as THREE.Material));
      expect(glass, url).toHaveLength(many);
      if (many > 1) continue;
      // the volume that its triangles enclose is less than nothing if they face inwards (the loose jewel has nearly all of them both ways)
      const at = glass[0].geometry.getAttribute('position'), [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
      let volume = 0;
      for (let i = 0; i < at.count; i += 3) {
        [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(at, i + k));
        volume += a.dot(b.cross(c)) / 6;
      }
      expect(volume, url).toBeLessThanOrEqual(url.includes('3015300') ? 1 : -1);
    }
  });
});
