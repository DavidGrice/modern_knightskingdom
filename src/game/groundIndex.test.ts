import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mulberry32 } from '@/lib/rng';
import { block, plate } from '@/testing/ground';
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

describe('what stands in the way on the ground', () => {
  /** how wide the body is that walks about here */
  const R = 0.45;
  /** a level yard with these things in it; one steps over whatever is no higher than 1 */
  const yard = (...things: THREE.Object3D[]) => indexGround(new THREE.Group().add(plate(0, 0, 0, 20), ...things));
  const off = (ground: ReturnType<typeof yard>, x: number, z: number, above = 1) => ground.keepOff(x, z, R, above);

  it('is nothing in the open, nor where what stands there is stepped over', () => {
    const ground = yard(block(5, 0, 1, 1, 3), block(-5, 0, 1, 1, 0.9));
    for (const [x, z] of [[0, 0], [5, 1.46], [3.5, 3], [-5, 0], [-4, 0.9], [60, 60]]) expect(off(ground, x, z)).toEqual({ x, z });
    expect(off(ground, 5, 1, 3)).toEqual({ x: 5, z: 1 }); // with his feet up on it already
    expect(indexGround(new THREE.Group()).keepOff(3, 4, R, 0)).toEqual({ x: 3, z: 4 });
  });

  it('puts a body off the side of a wall it came to, its own width away, and slides it along', () => {
    const ground = yard(block(5, 0, 0.4, 10, 4)); // 0.8 m thick, from 4.6 to 5.4
    for (const [x, z, side] of [[4.3, 2, 4.6 - R], [4.59, -7.3, 4.6 - R], [5.7, 3, 5.4 + R], [5.41, 0, 5.4 + R]]) {
      const at = off(ground, x, z)!;
      expect(at.x).toBeCloseTo(side, 5);
      expect(at.z).toBeCloseTo(z, 5); // as far along it as before
    }
    expect(off(ground, 5, 2)).toBeNull(); // in the middle of it there is no side
    // round its end, and round a post thinner than any two footsteps are apart
    const end = off(ground, 5, 10.2)!;
    expect([end.x, end.z]).toEqual([expect.closeTo(5, 5), expect.closeTo(10 + R, 5)]);
    const post = off(yard(block(3, 3, 0.02, 0.02, 2)), 3.2, 3.2)!;
    expect(Math.hypot(post.x - 3.02, post.z - 3.02)).toBeCloseTo(R, 5);
  });

  it('holds it clear of both walls in a corner', () => {
    const ground = yard(block(5, 0, 0.4, 10, 4), block(0, 5, 10, 0.4, 4));
    const at = off(ground, 4.4, 4.5)!;
    expect([at.x, at.z]).toEqual([expect.closeTo(4.6 - R, 4), expect.closeTo(4.6 - R, 4)]);
  });

  it('keeps it off a slope from where that gets too high, not from its foot', () => {
    // rising two metres with each to the east, from x = 0
    const slope = indexGround(plate(0, 0, 0, 10, 2));
    expect(off(slope, 0, 0)).toEqual({ x: 0, z: 0 });
    expect(off(slope, 0.4, 0)!.x).toBeCloseTo(0.5 - R, 5);
    expect(off(slope, 0.6, 0)).toBeNull();
  });

  it('is what a slow look at every spot of a triangle finds, whichever way that hangs', () => {
    const random = mulberry32(11), within = (lo: number, hi: number) => lo + random() * (hi - lo), ABOVE = 1, FINE = 60;
    let clear = 0, put = 0, under = 0;
    for (let i = 0; i < 400; i++) {
      const [a, b, c] = [0, 1, 2].map(() => [within(-2, 2), within(-1, 3), within(-2, 2)]);
      const ground = indexGround(mesh([...a, ...b, ...c])), x = within(-1.5, 1.5), z = within(-1.5, 1.5);
      /** how far (px, pz) is from the part of it that is too high to step over, to a hundredth or two */
      const away = (px: number, pz: number) => {
        let least = Infinity;
        for (let u = 0; u <= FINE; u++) for (let v = 0; v <= FINE - u; v++) {
          const [cx, cy, cz] = [0, 1, 2].map((k) => (a[k] * u + b[k] * v + c[k] * (FINE - u - v)) / FINE);
          if (cy > ABOVE) least = Math.min(least, Math.hypot(cx - px, cz - pz));
        }
        return least;
      };
      const found = away(x, z), at = off(ground, x, z, ABOVE);
      if (at === null) { under++; expect(found).toBeLessThan(0.06); continue; }
      expect(away(at.x, at.z)).toBeGreaterThan(R - 1e-4);
      if (at.x === x && at.z === z) { clear++; continue; }
      put++;
      expect(found).toBeLessThan(R + 0.06);
      // no further than it has to be
      expect(Math.abs(Math.hypot(at.x - x, at.z - z) - (R - found))).toBeLessThan(0.06);
    }
    expect(Math.min(clear, put, under)).toBeGreaterThan(15);
  });
});
