import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile } from '@/testing/assets';
import { materialsOf } from '../meshesOf';
import { loadDonor } from './donors';

describe.skipIf(!hasFile('/assets/minifigs/minifigjohnmayne00.obj'))("the original's figures (this machine only)", () => {
  it('are of plastic that shines softly, seen from either side', async () => {
    for (const [number, part] of (await loadDonor('minifigjohnmayne00')).parts) {
      for (const material of materialsOf(part) as THREE.MeshPhongMaterial[]) {
        // (their files have it glint: at 224, and more than four times as brightly)
        expect(material.shininess, `${number}`).toBeLessThan(60);
        expect(material.specular.r, `${number}`).toBeLessThan(0.1);
        expect(material.side, `${number}`).toBe(THREE.DoubleSide);
      }
    }
  });

  it('are round where they are meant to be: a hat and a head are, and a foot is not', async () => {
    const { bones, parts } = await loadDonor('minifigjohnmayne00');
    /** how many of its triangles are lit from another way at one corner than at the next, as a share of all */
    const rounded = ({ geometry }: THREE.Mesh): number => {
      const normal = geometry.getAttribute('normal'), [one, other] = [new THREE.Vector3(), new THREE.Vector3()];
      const triangles = Array.from({ length: normal.count / 3 }, (_, t) => [1, 2].some((k) => (
        one.fromBufferAttribute(normal, 3 * t).distanceTo(other.fromBufferAttribute(normal, 3 * t + k)) > 1e-3)));
      return triangles.filter(Boolean).length / triangles.length;
    };
    expect(rounded(parts.get(21)!)).toBeGreaterThan(0.8); // his head and his hat are one part
    for (const bone of ['leftfoot', 'rightfoot'] as const) for (const foot of bones[bone]!.meshes) expect(rounded(foot)).toBeLessThan(0.2);
  });
});
