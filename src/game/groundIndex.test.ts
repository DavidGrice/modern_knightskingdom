import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mulberry32 } from '@/lib/rng';
import { indexGround } from './groundIndex';

// The index gives the height a ray from the sky finds: three's own raycaster is asked the same questions.

const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
/** a mesh of loose triangles, nine numbers each, or of shared corners and an index */
function mesh(corners: number[], index?: number[]): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  if (index) g.setIndex(index);
  return new THREE.Mesh(g, material);
}
const ray = new THREE.Raycaster();
function rayHeight(root: THREE.Object3D, x: number, z: number): number | null {
  ray.set(new THREE.Vector3(x, 1000, z), new THREE.Vector3(0, -1, 0));
  return ray.intersectObject(root, true)[0]?.point.y ?? null;
}

describe('the height of the ground at a spot', () => {
  it('is what a ray from the sky finds, over any heap of triangles, however large, steep or deep', () => {
    const random = mulberry32(7);
    const within = (lo: number, hi: number) => lo + random() * (hi - lo);
    for (const [count, spread, size] of [[1, 10, 20], [40, 50, 30], [600, 200, 12], [60, 3, 0.5]]) {
      const corners: number[] = [];
      for (let t = 0; t < count; t++) {
        const at = [within(-spread, spread), within(-20, 20), within(-spread, spread)];
        for (let c = 0; c < 3; c++) corners.push(at[0] + within(-size, size), at[1] + within(-size, size), at[2] + within(-size, size));
      }
      const root = new THREE.Group().add(mesh(corners));
      const ground = indexGround(root);
      let found = 0;
      for (let i = 0; i < 400; i++) {
        const x = within(-1.2, 1.2) * (spread + size), z = within(-1.2, 1.2) * (spread + size);
        const want = rayHeight(root, x, z), got = ground.heightAt(x, z);
        if (want === null) { expect(got).toBeNull(); continue; }
        found++;
        expect(got).toBeCloseTo(want, 3);
      }
      expect(found).toBeGreaterThan(count > 1 ? 20 : 0);
    }
  });

  it('is of the ground where it stands: moved, turned, stretched and hung in other groups', () => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(4, 1, 2), material);
    const tilted = new THREE.Group().add(plate);
    tilted.rotation.set(0.2, 0.7, 0);
    tilted.scale.set(3, 1, 3);
    const root = new THREE.Group().add(tilted);
    root.position.set(1300, 5, 1000);
    const parent = new THREE.Group().add(root);
    parent.position.y = 10;
    const ground = indexGround(root); // no matrix of it was ever worked out
    for (const [x, z] of [[1300, 1000], [1302, 1001], [1297, 998]]) expect(ground.heightAt(x, z)).toBeCloseTo(rayHeight(root, x, z)!, 4);
    expect(ground.heightAt(0, 0)).toBeNull();
    expect(ground.bounds!.minX).toBeGreaterThan(1290);
    expect(ground.bounds!.maxX).toBeLessThan(1310);
  });

  it('has no gap along an edge two triangles share, nor at a corner many do', () => {
    const plane = new THREE.PlaneGeometry(90, 90, 9, 9).rotateX(-Math.PI / 2);
    const ground = indexGround(new THREE.Mesh(plane, material));
    for (let i = 0; i <= 90; i++) {
      for (const [x, z] of [[-45 + i, -45 + i], [-45 + i, 45 - i], [-45 + i, -5], [5, -45 + i]]) expect(ground.heightAt(x, z)).toBeCloseTo(0, 9);
    }
  });

  it('is the highest surface of several, whichever comes first, and shared corners count as loose ones do', () => {
    const square = (y: number, half: number) => mesh([-half, y, -half, half, y, -half, half, y, half, -half, y, half], [0, 1, 2, 0, 2, 3]);
    for (const order of [[1, 5, 3], [5, 3, 1], [3, 1, 5]]) {
      const ground = indexGround(new THREE.Group().add(...order.map((y) => square(y, 11 - y * 2))));
      expect([0, 4, 8, 12].map((x) => ground.heightAt(x, 0.1))).toEqual([5, 3, 1, null]);
    }
  });

  it('passes over a wall seen edge on, and pieces drawn somewhere else than where they are kept', () => {
    const wall = mesh([0, 0, -5, 0, 9, -5, 0, 9, 5]);
    const copies = new THREE.InstancedMesh(new THREE.BoxGeometry(10, 10, 10), material, 3);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), material);
    expect(indexGround(new THREE.Group().add(wall, copies, floor)).heightAt(0, 0)).toBeCloseTo(0, 9);
    expect(indexGround(new THREE.Group().add(wall)).heightAt(0, 0)).toBeNull();
  });

  it('is nowhere where there is no ground at all', () => {
    const ground = indexGround(new THREE.Group());
    expect([ground.heightAt(0, 0), ground.bounds]).toEqual([null, null]);
  });
});
