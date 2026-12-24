import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { materialsOf, meshesOf } from './meshesOf';
import { colourGlb, colourObj } from './modelColours';
import generated from './modelColours.generated.json';
import { pictureOn } from './modelPictures';
import { GOLD, PolishedMaterial, SILVER } from './polish';
import { loadDonor } from './rig/donors';
import { UNIT } from './rig/figures';
import figures from './rig/figures.generated.json';

type Runs = readonly (readonly number[])[]; // [part or mesh, the first of its triangles, how many]
const table = generated as unknown as Record<string, { under?: Record<string, Runs>; metal?: Record<string, { parts?: readonly number[]; runs?: Runs }> }>;
const metalsOf = (name: string) => Object.entries(table[name].metal ?? {}).map(([hex, { parts = [], runs = [] }]) => ({ metal: `#${hex}`, parts, runs }));

/** as many parts as the table speaks of, each of 700 triangles in one plain and one printed material */
function partsOf(name: string): THREE.Mesh[] {
  const printed = Object.values(table[name].under ?? {}).flat().map(([part]) => part);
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
    const runs = metalsOf(name).flatMap((metal) => metal.runs), root = new THREE.Group();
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
