import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mulberry32 } from '@/lib/rng';
import { block, plate } from '@/testing/ground';
import { indexGround, overlaid, type Survey } from './groundIndex';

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
    expect(ground.survey()).toEqual({ x0: 0, z0: 0, cols: 0, rows: 0, heights: new Float32Array(0), on: new Uint16Array(0), wears: [] });
  });
});

describe('a survey of the ground', () => {
  it('has the height at every full metre that it has there, and none all round its edge', () => {
    const random = mulberry32(5), within = (lo: number, hi: number) => lo + random() * (hi - lo);
    let land = 0, none = 0;
    for (const [count, spread, size] of [[1, 6, 9], [30, 20, 9], [500, 40, 4], [200, 8, 0.6]]) {
      const corners: number[] = [];
      for (let t = 0; t < count; t++) {
        const at = [within(-spread, spread) - 300.4, within(-9, 9), within(-spread, spread) + 77.7];
        for (let c = 0; c < 3; c++) corners.push(at[0] + within(-size, size), at[1] + within(-3, 3), at[2] + within(-size, size));
      }
      const ground = indexGround(mesh(corners)), { x0, z0, cols, rows, heights } = ground.survey(), { minX, maxX, minZ, maxZ } = ground.bounds!;
      expect([x0 < minX, x0 + cols - 1 > maxX, z0 < minZ, z0 + rows - 1 > maxZ, heights.length]).toEqual([true, true, true, true, cols * rows]);
      heights.forEach((y, at) => {
        const want = ground.heightAt(x0 + at % cols, z0 + Math.floor(at / cols));
        if (want === null) { none++; expect(y).toBeNaN(); } else { land++; expect(y).toBeCloseTo(want, 4); }
      });
    }
    expect(Math.min(land, none)).toBeGreaterThan(1000);
  });

  /** what the ground wears at a full metre */
  const wornAt = ({ x0, z0, cols, on, wears }: Survey, x: number, z: number) => wears[on[(z - z0) * cols + x - x0]].name;
  /** a level square of it that wears that */
  const clad = (name: string, ...of: Parameters<typeof plate>) => {
    const group = plate(...of);
    (group.children[0] as THREE.Mesh).material = new THREE.MeshBasicMaterial({ name });
    return group;
  };

  it('says of each of those heights what the ground wears there: what is on top, whichever came first', () => {
    const [low, high, small] = [clad('low', 0, 1, 0, 10), clad('high', 5, 3, 0, 5), clad('small', 0, 2, 0, 2)];
    for (const order of [[low, high, small], [small, high, low], [high, low, small]]) {
      const survey = indexGround(new THREE.Group().add(...order)).survey();
      expect([[-6, 0], [-1, 1], [1, -1], [8, 4], [8, 7]].map(([x, z]) => wornAt(survey, x, z))).toEqual(['low', 'small', 'high', 'high', 'low']);
      expect(survey.on.length).toBe(survey.heights.length);
    }
  });

  it('tells the parts of one mesh apart that wear different things', () => {
    const [grass, rock, snow] = ['grass', 'rock', 'snow'].map((name) => new THREE.MeshBasicMaterial({ name }));
    // three squares side by side, ten metres each; the first and the last wear the same
    const corners = [0, 10, 20].flatMap((x) => [[x, 0], [x, 10], [x + 10, 10], [x, 0], [x + 10, 10], [x + 10, 0]].flatMap(([a, b]) => [a, 1, b]));
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    for (const [n, which] of [1, 2, 1].entries()) geometry.addGroup(n * 6, 6, which);
    const survey = indexGround(new THREE.Group().add(clad('before', 50, 0, 0, 5), new THREE.Mesh(geometry, [grass, rock, snow]))).survey();
    expect([[5, 5], [15, 5], [25, 5], [50, 0]].map(([x, z]) => wornAt(survey, x, z))).toEqual(['rock', 'snow', 'rock', 'before']);
    // (three draws a mesh with one material whole, whatever its groups say)
    const plain = indexGround(new THREE.Mesh(geometry, rock)).survey();
    expect([5, 15, 25].map((x) => wornAt(plain, x, 5))).toEqual(['rock', 'rock', 'rock']);
  });

  it('is one with another laid over it: that where it has any ground, and this all round it', () => {
    const survey = (...of: Parameters<typeof clad>) => indexGround(clad(...of)).survey(), low = survey('low', 0, -4, 0, 10), high = survey('high', 8, 6, -3, 5);
    const both = overlaid(high, low), { x0, z0, cols, rows, heights } = both, at = (x: number, z: number) => [heights[(z - z0) * cols + x - x0], wornAt(both, x, z)];
    expect([at(-9, 9), at(9, 9), at(9, 1), at(12, -3), at(4, -7)]).toEqual([[-4, 'low'], [-4, 'low'], [6, 'high'], [6, 'high'], [6, 'high']]);
    expect([at(12, 9)[0], heights.length, x0, z0, x0 + cols, z0 + rows]).toEqual([NaN, cols * rows, -11, -11, 15, 12]);
  });

  it('knows a line of points that lies just on the edge between two pieces', () => {
    const { x0, z0, cols, heights } = indexGround(new THREE.Group().add(plate(-5, 0, 0, 5), plate(5, 2, 0, 5))).survey();
    const at = (x: number, z: number) => heights[(z - z0) * cols + x - x0];
    expect([at(-10, 5), at(-1, 0), at(0, 0), at(0, -5), at(10, 3)]).toEqual([0, 0, 2, 2, 2]);
    expect([at(-11, 0), at(11, 0), at(0, 6), at(0, -6)]).toEqual([NaN, NaN, NaN, NaN]);
  });
});

describe('a straight way over the ground', () => {
  it('meets it where a close look along the way first finds itself under it, over any heap of triangles', () => {
    const random = mulberry32(23), within = (lo: number, hi: number) => lo + random() * (hi - lo), FINE = 4000;
    let met = 0, clear = 0;
    for (const [count, spread, size] of [[1, 6, 8], [40, 30, 12], [400, 60, 6]]) {
      const corners: number[] = [];
      for (let t = 0; t < count; t++) {
        const at = [within(-spread, spread), within(-6, 6), within(-spread, spread)];
        for (let c = 0; c < 3; c++) corners.push(at[0] + within(-size, size), at[1] + within(-3, 3), at[2] + within(-size, size));
      }
      const ground = indexGround(mesh(corners));
      for (let i = 0; i < 60; i++) {
        const spot = () => [within(-1.2, 1.2) * spread, within(-4, 12), within(-1.2, 1.2) * spread];
        const [ax, ay, az] = spot(), [bx, by, bz] = spot(), got = ground.meets(ax, ay, az, bx, by, bz);
        const at = (t: number) => ay + (by - ay) * t - (ground.heightAt(ax + (bx - ax) * t, az + (bz - az) * t) ?? -Infinity);
        let want: number | null = null;
        for (let n = 0; n <= FINE && want === null; n++) if (at(n / FINE) <= 0) want = n / FINE;
        if (want === null) {
          // (a corner it touches between two of those looks is met all the same)
          if (got === null) clear++; else expect(at(got)).toBeLessThan(1e-3);
          continue;
        }
        met++;
        expect(got).not.toBeNull();
        expect(got!).toBeLessThanOrEqual(want);
        expect(at(got! + 1e-7)).toBeLessThan(1e-3);
      }
    }
    expect(Math.min(met, clear)).toBeGreaterThan(20);
  });

  it('is stopped by a wall however thin, by a hill, and by the ground itself, and not by what it passes over or beside', () => {
    const ground = indexGround(new THREE.Group().add(plate(0, 0, 0, 50), block(10, 0, 0.01, 5, 3)));
    expect(ground.meets(0, 1, 0, 20, 1, 0)).toBeCloseTo(9.99 / 20, 6);
    expect(ground.meets(20, 1, 0, 0, 1, 0)).toBeCloseTo(9.99 / 20, 6); // and from its other side
    expect(ground.meets(0, 1, 0, 20, 6, 0)).toBeNull(); // 3.5 m up over it
    expect(ground.meets(0, 1, 6, 20, 1, 6)).toBeNull(); // past its end
    expect(ground.meets(0, 2, -8, 0, -2, 8)).toBeCloseTo(0.5, 6);
    expect(ground.meets(3, 4, 3, 3, -4, 3)).toBeCloseTo(0.5, 6); // straight down
    expect(ground.meets(3, 4, 3, 3, 9, 3)).toBeNull();
    expect(ground.meets(3, -1, 3, 9, -1, 3)).toBe(0); // under it from the start
    expect(ground.meets(60, 1, 60, 90, -5, 90)).toBeNull(); // past the edge of all there is
    expect(indexGround(new THREE.Group()).meets(0, 5, 0, 0, -5, 0)).toBeNull();
    const hill = indexGround(plate(0, 0, 0, 10, 0.5)); // half a metre higher with each to the east
    expect(hill.meets(-10, 1, 0, 10, 1, 0)).toBeCloseTo(12 / 20, 6);
  });
});

describe('a straight way through the ground from above', () => {
  it('is stopped where it goes down through it, and not where it is beneath it from the edge on', () => {
    const roof = indexGround(plate(0, 5, 0, 10, 0.1)); // between 4 m high in the west and 6 in the east
    const met = (ay: number, by: number, from = -20, to = 20) => roof.meets(from, ay, 0, to, by, 0, true);
    expect([met(1, 1), met(1, 1, -5, 5), met(1, 9, -5, 5)]).toEqual([null, null, null]); // under it, or up through it
    expect(roof.meets(-20, 1, 0, 20, 1, 0)).toBeCloseTo(0.25, 5); // (which is under the ground, for whoever asks for that)
    expect([met(9, 1), met(5, 5), met(20, -20, 0, 0)]).toEqual([0.5, 0.5, 15 / 40].map((t) => expect.closeTo(t, 5)));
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
    expect(ground.roomAt(at.x, at.z, R, 1)).toBe(true);
  });

  it('leaves room for it wherever nothing too high is nearer than it is wide', () => {
    const ground = yard(block(5, 0, 1, 10, 3), block(6 + 2 * R + 1.1, 0, 1, 10, 3)); // (between the two there is 0.1 m to spare)
    const room = (x: number, z = 0, above = 1) => ground.roomAt(x, z, R, above);
    expect([room(0), room(3.5), room(3.6), room(5), room(6.05 + R), room(6.15 + R), room(3.6, 10.5)]).toEqual([true, true, false, false, true, false, true]);
    expect(room(5, 0, 3)).toBe(true); // on top of it
    expect(indexGround(new THREE.Group()).roomAt(0, 0, R, 0)).toBe(true);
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
