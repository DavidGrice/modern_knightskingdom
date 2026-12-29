import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile, loadGlb } from '@/testing/assets';
import { dull, isLand, isTree, ROCKS } from './landscape';
import { meshesOf } from './meshesOf';
import { pictureName, pictureOn } from './modelPictures';
import { WORLD_SCALE } from './scale';
import { castsShadow } from './shadows';

/** as a model file has it, white but for one green dot */
const wearing = (name: string, more: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial => {
  const dots = new Uint8Array(16).fill(255);
  dots.set([20, 120, 30, 255], 4);
  return new THREE.MeshStandardMaterial({ name, map: new THREE.DataTexture(dots, 2, 2), side: THREE.DoubleSide, ...more });
};

describe('what a landscape wears', () => {
  it('has no shine to it: its grass, and its water, which one sees through', () => {
    const grass = wearing('tex184'), water = wearing('tex199', { transparent: true, opacity: 0.5, depthWrite: false });
    for (const material of [grass, water]) {
      const { name, map, transparent, opacity, depthWrite, side } = material;
      expect(dull(material)).toMatchObject({ isMeshLambertMaterial: true, name, map, transparent, opacity, depthWrite, side, alphaTest: 0 });
      expect(isTree(dull(material))).toBe(false);
    }
  });

  it('is the land itself if it is grass, rock, sand or snow, and not a tree, water or a brick', () => {
    const land = Array.from({ length: 265 }, (_, number) => number).filter((number) => isLand(wearing(pictureName(number))));
    expect(land).toEqual([176, 177, 182, 184, 185, 186, 187, 188, 189, 190, 192, 193, 194, 195, 196, 198]);
    expect(isLand(wearing('pal031'))).toBe(false);
    expect(isLand(dull(wearing('tex187')))).toBe(true);
    expect([...ROCKS.keys()].filter((rock) => !land.includes(rock))).toEqual([]);
    expect([177, 184, 189].filter((soft) => ROCKS.has(soft))).toEqual([]); // sand, grass and a river's bank
  });

  it('is worn by nothing else: a brick, its studs and what is printed on it stay as they are', () => {
    for (const name of ['', 'tex001_s50t0', 'tex164_s50t0', 'tex250_s50t0', 'glit030_s50t0', 'pal031']) {
      const material = wearing(name);
      expect(dull(material), name).toBe(material);
    }
  });

  it('is light on the rock behind it if it is a waterfall, and haze takes it away and adds none of its own', () => {
    const fall = dull(wearing('tex203')).clone(), shader = { fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    expect(fall).toMatchObject({ isMeshLambertMaterial: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    fall.onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader).toContain('mix( gl_FragColor.rgb, vec3( 0.0 ), fogFactor )');
    expect(['tex203', 'tex199', 'tex184'].map((name) => castsShadow(dull(wearing(name))))).toEqual([false, true, true]);
  });

  it('is cut out of its card if it is a tree, which is drawn from both sides and hides what is behind it', () => {
    const card = wearing('tex180'), tree = dull(card) as THREE.MeshLambertMaterial;
    expect(isTree(tree)).toBe(true);
    expect(tree).toMatchObject({ name: 'tex180', alphaTest: 0.5, transparent: false, depthWrite: true, side: THREE.DoubleSide });
    const alphas = [...(tree.map!.image as { data: Uint8Array }).data].filter((_, i) => i % 4 === 3);
    expect(alphas).toEqual([0, 255, 0, 0]);
  });

  it('is lit from above if it is a tree, whichever way its card stands, and so is a copy of it', () => {
    const tree = dull(wearing('tex180')), shader = { fragmentShader: THREE.ShaderLib.lambert.fragmentShader };
    const copy = tree.clone() as THREE.MeshLambertMaterial;
    expect([isTree(copy), copy.map, copy.alphaTest]).toEqual([true, (tree as THREE.MeshLambertMaterial).map, 0.5]);
    copy.onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader).not.toContain('#include <normal_fragment_begin>');
    expect(shader.fragmentShader).toContain('vec3 normal = normalize( viewMatrix[ 1 ].xyz );');
  });
});

describe("the original's worlds (this machine only)", () => {
  /** the meshes that are trees and tufts, by their place in the file: single ones, and the walls of forest along the hillsides */
  const TREES: Record<string, number[]> = {
    'template-01': [55, 56, 57, 58, 59, 60, 61, 62, 63],
    'template-02': [40, 41],
    'template-03': [27, 28, 29, 30, 31, 32],
    'template-04': [37, 39, 40, 41, 42, 43, 44, 45],
    'template-05': [41, 44, 45, 46, 47, 48, 49],
    'template-06': [71, 74, 75, 76, 77, 78, 79, 80, 81],
    'template-07': [31],
    'template-08': [1, 2],
    'template-09': [],
  };
  const url = (world: string) => `/assets/worlds/${world}.glb`;

  it.skipIf(!Object.keys(TREES).every((world) => hasFile(url(world))))("have as much of a hillside under each picture of rock as `ROCKS` says, half of them more and half of them less", async () => {
    const found = new Map([...ROCKS.keys()].map((rock) => [rock, [] as { wide: number; area: number }[]]));
    for (const world of Object.keys(TREES)) {
      for (const mesh of meshesOf(await loadGlb(url(world)))) {
        const { index, attributes: { position, uv } } = mesh.geometry, those = found.get(pictureOn(mesh.material as THREE.Material) ?? NaN);
        for (let i = 0; those && i < (index ?? position).count; i += 3) {
          const of = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k), triangle = new THREE.Triangle(...of.map((n) => new THREE.Vector3().fromBufferAttribute(position, n)));
          const [p, q, r] = of.map((n) => new THREE.Vector2(uv.getX(n), uv.getY(n))), area = triangle.getArea() * WORLD_SCALE ** 2, part = Math.abs(q.sub(p).cross(r.sub(p))) / 2;
          if (part > 1e-9) those.push({ wide: Math.sqrt(area / part), area });
        }
      }
    }
    for (const [rock, those] of found) {
      const half = those.reduce((sum, { area }) => sum + area, 0) / 2;
      let sum = 0;
      const middle = those.sort((p, q) => p.wide - q.wide).find(({ area }) => (sum += area) >= half)!;
      expect(middle.wide, `${rock}`).toBeCloseTo(ROCKS.get(rock)!, -0.5);
    }
  }, 30_000);

  it.skipIf(!Object.keys(TREES).every((world) => hasFile(url(world))))('have their trees known, every one, and all that is large in them is land', async () => {
    for (const [world, trees] of Object.entries(TREES)) {
      const meshes = meshesOf(await loadGlb(url(world)));
      expect(meshes.flatMap(({ material }, i) => (isTree(material) ? [i] : [])), world).toEqual(trees);
      const reach = ({ geometry }: THREE.Mesh): number => {
        geometry.computeBoundingBox();
        const { x, z } = geometry.boundingBox!.getSize(new THREE.Vector3());
        return Math.min(x, z);
      };
      for (const mesh of meshes) {
        const material = mesh.material as THREE.Material, picture = pictureOn(material);
        // (a brick's picture goes no farther than what is built of it does: twenty bricks of the largest)
        if (picture === null && (material as THREE.MeshStandardMaterial).map) expect(reach(mesh), `${world} ${material.name}`).toBeLessThan(4000);
      }
    }
  }, 30_000);
});
