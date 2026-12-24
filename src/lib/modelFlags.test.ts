import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasGlb, loadGlb } from '@/testing/glb';
import { hangFlags } from './modelFlags';

type Point = [x: number, y: number, z: number];

/** a model of these corners, all looking the same way */
function model(corners: Point[], normal: Point = [0, 0.6, -0.8]): THREE.Group {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => normal), 3));
  return new THREE.Group().add(new THREE.Mesh(geometry));
}
const read = (root: THREE.Object3D, what: 'position' | 'normal'): number[][] => {
  const { array } = (root.children[0] as THREE.Mesh).geometry.getAttribute(what);
  return Array.from({ length: array.length / 3 }, (_, i) => [...array.slice(3 * i, 3 * i + 3)].map((n) => Math.round(n * 100) / 100 + 0));
};

describe('hangFlags', () => {
  // the plain corner tower's: its bar is at a height of 95.2 (these files count downwards), four in front of the wall
  const board: Point = [24, -99.2, 3.6];
  const clip: Point = [24, -79.2, 2.4];
  const [bar, arm, wall]: Point[] = [[24, -96.8, 4], [27.2, -92.8, 8], [24, -84, 8]];

  it('turns a flag that stands on its clips half round, so that they hold the bar and the board hangs from it', () => {
    const tower = model([board, clip]);
    hangFlags('oc6098-4', tower);
    expect(read(tower, 'position')).toEqual([[24, -75.2, 4.4], [24, -95.2, 5.6]]);
    expect(read(tower, 'normal')).toEqual([[0, -0.6, 0.8], [0, -0.6, 0.8]]);
  });

  it('leaves the bar, the arms that hold it and the wall behind where they are', () => {
    const tower = model([bar, arm, wall]);
    hangFlags('oc6098-4', tower);
    expect(read(tower, 'position')).toEqual([bar, arm, wall]);
    expect(read(tower, 'normal')).toEqual([[0, 0.6, -0.8], [0, 0.6, -0.8], [0, 0.6, -0.8]]);
  });

  it('does so once, however many ask for the same model', () => {
    const tower = model([board]);
    hangFlags('oc6098-4', tower);
    hangFlags('oc6098-4', tower);
    expect(read(tower, 'position')).toEqual([[24, -75.2, 4.4]]);
  });

  it('leaves every other model alone', () => {
    const tower = model([board, clip]);
    hangFlags('oc6098-6', tower);
    expect(read(tower, 'position')).toEqual([board, clip]);
  });

  describe.each(['oc6098-3', 'oc6098-4', 'oc6098b1', 'oc6098b3'])('%s, the real file (this machine only)', (name) => {
    const file = `/assets/props/buildings/${name}.glb`;
    it.skipIf(!hasGlb(file))('hangs its lion upright, with the clips round the bar', async () => {
      const piece = await loadGlb(file);
      const corners = (): { at: THREE.Vector3; v: number | null }[] => {
        const all: { at: THREE.Vector3; v: number | null }[] = [];
        piece.traverse((o) => {
          const { position, uv } = (o as THREE.Mesh).geometry?.attributes ?? {};
          for (let i = 0; i < (position?.count ?? 0); i++) all.push({ at: new THREE.Vector3().fromBufferAttribute(position, i), v: uv ? uv.getY(i) : null });
        });
        return all;
      };
      const before = corners();
      hangFlags(name, piece);
      const after = corners();
      const flag = after.filter(({ at }, i) => !at.equals(before[i].at));
      expect(flag).toHaveLength(3 * (168 + 4)); // the board with its clips, and the lion on either side of it

      // the upper edge of the lion's picture is at the upper edge of the board (these files count heights downwards)
      const lion = flag.filter(({ v }) => v !== null);
      const [upper, lower] = [Math.min(...lion.map(({ at }) => at.y)), Math.max(...lion.map(({ at }) => at.y))];
      expect(lower - upper).toBeCloseTo(15, 1);
      expect(lion.filter(({ at, v }) => Math.abs(at.y - (v === 0 ? upper : lower)) > 0.1)).toEqual([]);

      // what sticks out of the wall there, and stayed where it was, is the bar and the two arms round it; the clips are
      // at their thickest at the height of what they hold
      const box = new THREE.Box3().setFromPoints(flag.map(({ at }) => at));
      const bar = new THREE.Box3().setFromPoints(after.filter((corner) => !flag.includes(corner) && box.containsPoint(corner.at)).map(({ at }) => at));
      const thickest = flag.filter(({ at }) => at.z - box.min.z < 0.05 || box.max.z - at.z < 0.05);
      expect(thickest.length).toBeGreaterThan(0);
      for (const { at } of thickest) expect(at.y).toBeCloseTo((bar.min.y + bar.max.y) / 2, 0);
    });
  });
});
