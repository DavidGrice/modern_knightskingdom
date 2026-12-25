import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { isCloth, scaleWaves, unfurlGlb, unfurlObj } from './cloth';
import { materialsOf, meshesOf } from './meshesOf';
import generated from './modelCloths.generated.json';
import { loadObjMtl } from './obj/load';

interface Wave { parts?: number[]; runs: number[][]; aside: number[]; swing: number[]; most: number; phase: number[] }
const table = generated as unknown as Record<string, Wave[]>;
const vector = (numbers: readonly number[]) => new THREE.Vector3().fromArray(numbers);

/** A spot of a cloth as the original's first drawing of it has it: so far `along` it from where it is held, so far `across`,
 *  and that much to the side. (It lies 7 from the middle of the model.) */
function spotOf({ aside, swing, most, phase }: Wave, along: number, across: number): THREE.Vector3 {
  const way = vector(aside), farther = vector(swing), to = farther.clone().normalize();
  const spot = to.clone().multiplyScalar(along - swing[3] / farther.length()).addScaledVector(way.clone().cross(to), across);
  return spot.addScaledVector(way, 7 + Math.min(most, along * farther.length()) * Math.sin(spot.dot(vector(phase)) + phase[3]));
}
/** the small triangles that a cloth of `count` is made of here, all over it, every other of them on its back */
const trianglesOf = (wave: Wave, count: number): THREE.Vector3[][] => Array.from({ length: count }, (_, t) => {
  const [along, across] = [0.37 * (t % 50), 0.7 * (t % 9)]; // (never where it stops going farther and farther)
  const corners = [spotOf(wave, along, across), spotOf(wave, along + 0.02, across), spotOf(wave, along, across + 0.02)];
  return t % 2 ? corners.reverse() : corners;
});
const facing = ([a, b, c]: THREE.Vector3[]) => b.clone().sub(a).cross(c.clone().sub(a)).normalize();

/** a mesh of `triangles`, lit from the way each of them faces */
function meshOf(triangles: THREE.Vector3[][]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry().setFromPoints(triangles.flat());
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(triangles.flatMap((corners) => corners.flatMap(() => facing(corners).toArray())), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(triangles.flat().flatMap((_, i) => [i, 0.5]), 2));
  return Object.assign(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 'red', map: new THREE.Texture() })));
}
/** the corners of `mesh`, by triangles */
function cornersOf({ geometry }: THREE.Mesh, from = 0, to = geometry.getAttribute('position').count / 3): THREE.Vector3[][] {
  const at = geometry.getAttribute('position');
  return Array.from({ length: to - from }, (_, t) => [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(at, 3 * (from + t) + k)));
}

/** the model `name` as its .glb file has it: its cloths where the table says, and seven triangles more in each of its meshes */
function modelOf(name: string): { root: THREE.Group; meshes: THREE.Mesh[] } {
  const waves = table[name], of = waves.flatMap(({ runs }) => runs.map(([mesh]) => mesh));
  const meshes = Array.from({ length: Math.max(...of) + 1 }, (_, i) => {
    const here = waves.filter(({ runs }) => runs[0][0] === i), many = Math.max(0, ...here.map(({ runs: [[, first, count]] }) => first + count)) + 7;
    const triangles = Array.from({ length: many }, (__, t) => [new THREE.Vector3(t, 0, i), new THREE.Vector3(t + 1, 0, i), new THREE.Vector3(t, 1, i)]);
    for (const wave of here) triangles.splice(wave.runs[0][1], wave.runs[0][2], ...trianglesOf(wave, wave.runs[0][2]));
    return meshOf(triangles);
  });
  const root = new THREE.Group().add(...meshes);
  for (const mesh of meshes) mesh.position.set(0, 0, 50); // where the file has it
  return { root, meshes };
}

/** Which of `cloths` the `nth` cloth of the model `name` has come to be in, and the first of its triangles there. (They are in
 *  the order of the meshes that they come from.) */
function placeOf(name: string, nth: number, cloths: readonly THREE.Mesh[]): { cloth: THREE.Mesh; from: number } {
  const from = table[name].map(({ runs: [[mesh]] }) => mesh), before = table[name].slice(0, nth).filter((_, i) => from[i] === from[nth]);
  return { cloth: cloths[[...new Set(from)].sort((a, b) => a - b).indexOf(from[nth])], from: before.reduce((sum, { runs: [[, , count]] }) => sum + count, 0) };
}

/** What becomes of the `i`th corner of `cloth` as it is drawn, after so much of a round: where it is, and which way it is lit
 *  from. (That is the sum that lib/cloth.ts has the graphics card do.) */
function drawn({ geometry: { attributes } }: THREE.Mesh, i: number, round: number): { at: THREE.Vector3; lit: THREE.Vector3 } {
  const [at, lit, sway, rise, run] = ['position', 'normal', 'sway', 'rise', 'run'].map((name) => new THREE.Vector3().fromBufferAttribute(attributes[name], i));
  const begin = attributes.sway.getW(i), swing = begin + attributes.rise.getW(i) + round;
  return { at: at.addScaledVector(sway, Math.sin(swing) - Math.sin(begin)), lit: lit.addScaledVector(rise, -Math.sin(swing)).addScaledVector(run, -Math.cos(swing)).normalize() };
}
const drawnCorners = (cloth: THREE.Mesh, triangle: number, round: number) => [0, 1, 2].map((k) => drawn(cloth, 3 * triangle + k, round));

afterEach(() => { vi.restoreAllMocks(); });

describe('the cloths of a model', () => {
  it('are taken out of it into meshes of their own, one to a material, and nothing else is', async () => {
    // a castle with three pennants, all of one colour, and a banner with a picture
    const { root, meshes } = modelOf('oc6098-2'), before = meshes.map((mesh) => cornersOf(mesh));
    await unfurlGlb('oc6098-2', meshes);
    const cloths = root.children.slice(meshes.length) as THREE.Mesh[];
    expect(cloths.map((cloth) => [isCloth(cloth), cornersOf(cloth).length, cloth.position.z])).toEqual([[true, 3 * 46, 50], [true, 192, 50]]);
    expect(cloths[0].geometry.getAttribute('uv').getX(0)).toBe(3 * 144);
    for (const [k, i] of [12, 14].entries()) {
      const [own, theirs] = [cloths[k].material, meshes[i].material] as THREE.MeshStandardMaterial[];
      expect(own).not.toBe(theirs);
      expect([own.color.getHex(), own.map]).toEqual([theirs.color.getHex(), theirs.map]);
    }
    // of the rest every triangle is where it was, and has its number still: those of the cloths show nowhere there
    const gone = (mesh: number, t: number) => table['oc6098-2'].some(({ runs: [[of, first, count]] }) => of === mesh && t >= first && t < first + count);
    meshes.forEach((mesh, i) => {
      expect(isCloth(mesh)).toBe(false);
      expect(cornersOf(mesh)).toEqual(before[i].map(([a, b, c], t) => (gone(i, t) ? [a, a, a] : [a, b, c])));
    });
  });

  it('go to either side of where they would hang, as the wave runs from where they are held, and each in a time of its own', async () => {
    for (const name of ['oc6098-2', 'oc6098b2', 'oc6096-1']) {
      const { root, meshes } = modelOf(name), before = meshes.map((mesh) => cornersOf(mesh));
      await unfurlGlb(name, meshes);
      const cloths = root.children.slice(meshes.length) as THREE.Mesh[];
      for (const [nth, wave] of table[name].entries()) {
        const { runs: [[mesh, first, count]], aside } = wave, { cloth, from } = placeOf(name, nth, cloths);
        expect(cornersOf(cloth, from, from + count)).toEqual(before[mesh].slice(first, first + count));
        for (const round of [0, 1, 2.5, 4]) {
          // so far through a round it is as if the original had drawn it then (and three knows how far it may go)
          const then = trianglesOf({ ...wave, phase: [...wave.phase.slice(0, 3), wave.phase[3] + round] }, count);
          for (let t = 0; t < count; t++) {
            drawnCorners(cloth, from + t, round - 2.4 * nth).forEach(({ at }, k) => expect(at.distanceTo(then[t][k])).toBeLessThan(1e-3));
            expect(then[t].every((corner) => cloth.geometry.boundingSphere!.containsPoint(corner))).toBe(true);
          }
        }
        const held = cornersOf(cloth, from, from + 1)[0][0], still = [0, 1, 2.5].map((round) => drawnCorners(cloth, from, round)[0].at);
        for (const at of still) expect(at.distanceTo(held)).toBeLessThan(1e-3);
        expect(held.dot(vector(aside))).toBeCloseTo(7, 3);
      }
    }
  });

  it('are lit as they are bent, on both their sides', async () => {
    const { root, meshes } = modelOf('oc6096-1');
    await unfurlGlb('oc6096-1', meshes);
    for (const cloth of root.children.slice(meshes.length) as THREE.Mesh[]) {
      for (let t = 0; t < cornersOf(cloth).length; t += 5) {
        for (const round of [0, 1, 2.5, 4]) {
          const corners = drawnCorners(cloth, t, round);
          expect(THREE.MathUtils.radToDeg(corners[0].lit.angleTo(facing(corners.map(({ at }) => at))))).toBeLessThan(1.5);
        }
      }
    }
  });

  it('go the slower the larger they are: a wave four times as long takes twice the time', async () => {
    const { root, meshes } = modelOf('oc6098-2');
    await unfurlGlb('oc6098-2', meshes);
    const [pennants, banner] = (root.children.slice(meshes.length) as THREE.Mesh[]).map(({ geometry }) => geometry.getAttribute('run').getW(0));
    const wide = (nth: number) => 1 / vector(table['oc6098-2'][nth].phase).length();
    expect(pennants / banner).toBeCloseTo(Math.sqrt(wide(1) / wide(0)), 4);
  });

  it('made smaller where they are, wave as if the whole model were: not so far, and quicker', async () => {
    const cloth = async () => {
      const { root, meshes } = modelOf('oc6096-1');
      await unfurlGlb('oc6096-1', meshes);
      return root.children[meshes.length] as THREE.Mesh;
    };
    const [whole, some] = await Promise.all([cloth(), cloth()]), { position, run } = some.geometry.attributes, half = position.count / 2;
    const theirs = Array.from({ length: half }, (_, i) => i); // the other half of it stays as it is
    for (const i of theirs) position.setXYZ(i, position.getX(i) / 4, position.getY(i) / 4, position.getZ(i) / 4);
    scaleWaves(some.geometry, theirs, 1 / 4);
    for (const i of [0, 7, half - 1, half, position.count - 1]) {
      const size = i < half ? 1 / 4 : 1;
      for (const round of [0, 1, 2.5, 4]) {
        const [as, is] = [drawn(whole, i, round), drawn(some, i, round)];
        expect(is.at.distanceTo(as.at.multiplyScalar(size))).toBeLessThan(1e-4);
        expect(is.lit.distanceTo(as.lit)).toBeLessThan(1e-4);
        expect(some.geometry.boundingSphere!.containsPoint(is.at)).toBe(true);
      }
      // (a quarter as large, it goes twice as often to and fro)
      expect(run.getW(i) / whole.geometry.getAttribute('run').getW(i)).toBeCloseTo(1 / Math.sqrt(size), 5);
    }
  });

  it('are whole parts of an .obj file, and take the place of these', async () => {
    const [, , flag] = table['oc6098b2'], pole = new THREE.MeshStandardMaterial(), body = Object.assign(meshOf(trianglesOf(flag, 3)), { name: '051_shape' });
    const part = Object.assign(meshOf(trianglesOf(flag, 192)), { name: '052_shape', material: [pole, new THREE.MeshStandardMaterial({ color: 'blue' })] });
    part.geometry.addGroup(0, 9, 0);
    part.geometry.addGroup(9, 3 * 192 - 9, 1);
    const root = new THREE.Group().add(body, part);
    await unfurlObj('oc6098b2', [body, part]);
    expect(root.children.map((mesh) => [mesh.name, isCloth(mesh)])).toEqual([['051_shape', false], ['052_shape', true]]);
    const cloth = root.children[1] as THREE.Mesh;
    expect(materialsOf(cloth).map((material) => (material as THREE.MeshStandardMaterial).color.getHexString())).toEqual(['ffffff', '0000ff']);
    expect(materialsOf(cloth).map((material) => material.customProgramCacheKey())).toEqual(['cloth', 'cloth']);
    expect(cloth.geometry.groups).toHaveLength(2);
    expect(drawn(cloth, 6, -2.4 * 2).at.distanceTo(spotOf(flag, 0.74, 1.4))).toBeLessThan(1e-3);
    expect(cloth.geometry.getAttribute('rise').getW(6)).toBeCloseTo(2.4 * 2, 5);
    for (const round of [0, 1, 2.5, 4]) expect(cloth.geometry.boundingSphere!.containsPoint(drawn(cloth, 6, round).at)).toBe(true);
  });

  it('have shadows of their own, in the shape that their picture is cut to', async () => {
    const { root, meshes } = modelOf('oc6098-2');
    (meshes.at(-1)!.material as THREE.Material).alphaTest = 0.5;
    await unfurlGlb('oc6098-2', meshes);
    const [pennants, banner] = root.children.slice(meshes.length) as THREE.Mesh[];
    // (three hands these what they need from what the cloth wears)
    expect(pennants.customDepthMaterial).not.toBe(banner.customDepthMaterial);
    expect([pennants, banner].map(({ material }) => (material as THREE.Material).alphaTest)).toEqual([0, 0.5]);
  });

  it('are none of them, in a model that has none', async () => {
    const { root, meshes } = modelOf('oc6098-6');
    await unfurlGlb('oc6096-5', meshes);
    await unfurlObj('oc6096-5', meshes);
    expect(root.children).toEqual(meshes);
    expect(meshes.some(({ geometry }) => geometry.getAttribute('sway'))).toBe(false);
  });

  it('wave wherever they are copied to, and so do their shadows', async () => {
    const { root, meshes } = modelOf('oc6098-6');
    await unfurlGlb('oc6098-6', meshes);
    const cloth = root.children.at(-1) as THREE.Mesh, copy = root.clone(true).children.at(-1) as THREE.Mesh;
    expect(isCloth(copy)).toBe(true);
    expect(copy.customDepthMaterial).toBe(cloth.customDepthMaterial);
    const [own, theirs] = [(copy.material as THREE.Material).clone(), cloth.material as THREE.Material];
    expect(own.onBeforeCompile).toBe(theirs.onBeforeCompile);
    // (its name, not the text of what changes its shader: once the game is packed another material's may be the same)
    expect([own, theirs, cloth.customDepthMaterial!].map((material) => material.customProgramCacheKey())).toEqual(['cloth', 'cloth', 'cloth']);
  });
});

describe('what a cloth is drawn with', () => {
  async function shaders() {
    const { root, meshes } = modelOf('oc6098-6');
    await unfurlGlb('oc6098-6', meshes);
    const cloth = root.children.at(-1) as THREE.Mesh;
    return ([[cloth.material, 'standard'], [cloth.customDepthMaterial, 'depth']] as const).map(([material, kind]) => {
      const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib[kind].vertexShader };
      (material as THREE.Material).onBeforeCompile(shader as never, null as never);
      return shader;
    });
  }

  it("finds each place in three's shaders that it changes", async () => {
    const [cloth, shadow] = await shaders();
    for (const { vertexShader } of [cloth, shadow]) {
      for (const line of ['attribute vec4 sway;', 'uniform float wind;', 'float swing = sway.w + rise.w + rounds * wind', 'transformed += sway.xyz * ( sin( swing ) - sin( sway.w ) );']) expect(vertexShader).toContain(line);
      const order = ['float swing', '#include <begin_vertex>', 'transformed +='].map((text) => vertexShader.indexOf(text));
      expect(order).toEqual(order.toSorted((a, b) => a - b));
      expect(order[0]).toBeGreaterThan(-1);
    }
    expect(cloth.vertexShader).toContain('#include <beginnormal_vertex>\n\tobjectNormal = normalize( objectNormal - rise.xyz * sin( swing ) - run.xyz * cos( swing ) );');
  });

  it('has one wind, which goes round once a minute', async () => {
    const [cloth, shadow] = await shaders();
    expect(cloth.uniforms.wind).toBe(shadow.uniforms.wind);
    const at = (seconds: number): number => {
      vi.spyOn(performance, 'now').mockReturnValue(1000 * seconds);
      return cloth.uniforms.wind.value / (2 * Math.PI);
    };
    expect([0, 15, 45, 60, 90].map(at)).toEqual([0, 0.25, 0.75, 0, 0.5]);
  });
});

// (the files are on this machine only)
describe("the cloths of the game's own files", () => {
  const PROPS = '/assets/props/', RIGS = `${PROPS}objrig/`;
  const FILES = [
    ...['06_l449500', '08_l7253400'].map((name) => `${PROPS}castle_accessories/${name}.glb`),
    ...['l7339232', 'oc4806b3', 'oc6096-1', 'oc6096-3', 'oc6096-4', 'oc6096b3'].map((name) => `${PROPS}lab/${name}.glb`),
    ...['oc6095-1', 'oc6095b4', 'oc6095b5', 'oc6096b5', 'oc6098-2', 'oc6098-6', 'oc6098b1', 'oc6098b2', 'oc6098b3'].map((name) => `${PROPS}buildings/${name}.glb`),
    ...['challenge-4', 'template-06'].map((name) => `/assets/worlds/${name}.glb`),
  ];
  const nameOf = (url: string) => url.split('/').at(-1)!.replace('.glb', '');
  const clothsIn = (root: THREE.Object3D) => meshesOf(root).filter(isCloth);

  it.skipIf(!FILES.every(hasFile)).each(FILES)('%s: hang in one plane, but for the wave they are drawn in', async (url) => {
    const name = nameOf(url), cloths = clothsIn(await loadGlb(url));
    for (const [nth, { runs: [[, , count], ...others], aside, most }] of table[name].entries()) {
      const { cloth, from } = placeOf(name, nth, cloths), { sway } = cloth.geometry.attributes;
      expect(others).toEqual([]);
      const corners = cornersOf(cloth, from, from + count).flat().map((corner, k) => {
        const i = 3 * from + k, way = new THREE.Vector3().fromBufferAttribute(sway, i);
        return { flat: corner.addScaledVector(way, -Math.sin(sway.getW(i))).dot(vector(aside)), far: way.length() };
      });
      const middle = corners.reduce((sum, { flat }) => sum + flat, 0) / corners.length;
      for (const { flat } of corners) expect(Math.abs(flat - middle)).toBeLessThan(most / 25);
      expect([Math.min, Math.max].map((end) => end(...corners.map(({ far }) => far)))).toEqual([expect.closeTo(0, 1), expect.closeTo(most, 1)]);
    }
    expect(cloths.flatMap((cloth) => cornersOf(cloth))).toHaveLength(table[name].reduce((sum, { runs: [[, , count]] }) => sum + count, 0));
  });

  const banner = `${PROPS}castle_accessories/18_l7196300.glb`;
  const both = [...FILES, banner].filter((url) => hasFile(url) && hasFile(`${RIGS}${nameOf(url)}.obj`));
  it.skipIf(!both.length)('are the same in the .obj file as in the .glb file', async () => {
    const all = (cloths: THREE.Mesh[]) => cloths.flatMap(({ geometry: { attributes: { position, sway } } }) => (
      Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getY(i), position.getZ(i), sway.getW(i)].map((n) => Math.round(50 * n) + 0).join(' '))
    )).sort();
    for (const url of both) {
      const [glb, obj] = [clothsIn(await loadGlb(url)), clothsIn(await loadObjMtl(RIGS, nameOf(url)))];
      expect(obj.length, url).toBeGreaterThan(0);
      expect(all(obj), url).toEqual(all(glb));
    }
  });

  it.skipIf(!hasFile(banner))('and the war banner, which hangs from its upper edge, and waves at the lower one', async () => {
    const [cloth, ...others] = clothsIn(await loadGlb(banner));
    expect(others).toEqual([]);
    const corners = cornersOf(cloth).flat(), box = new THREE.Box3().setFromPoints(corners);
    expect([box.min.y, box.max.y]).toEqual([-128, 0]);
    corners.forEach((corner, i) => {
      const depths = [0, 1, 2, 3, 4, 5].map((round) => drawn(cloth, i, round).at.z - 8.8), far = Math.max(...depths) - Math.min(...depths);
      if (corner.y < -120) expect(depths).toEqual(depths.map(() => expect.closeTo(0, 2)));
      if (corner.y > -5) expect(far).toBeGreaterThan(7);
    });
  });
});
