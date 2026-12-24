import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { mulberry32 } from './rng';
import { entersBox } from './segmentBox';

/** against the box from (1, 0, -1) to (3, 2, 1) */
const enters = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => (
  entersBox(ax, ay, az, bx - ax, by - ay, bz - az, 1, 3, 0, 2, -1, 1)
);

describe('a straight way against a box', () => {
  it('enters it where it meets its first side, from any of them', () => {
    expect(enters(0, 1, 0, 4, 1, 0)).toBeCloseTo(0.25, 9);
    expect(enters(4, 1, 0, 0, 1, 0)).toBeCloseTo(0.25, 9);
    expect(enters(2, 6, 0, 2, -2, 0)).toBeCloseTo(0.5, 9);
    expect(enters(2, 1, -3, 2, 1, 1)).toBeCloseTo(0.5, 9);
    expect(enters(2, 1, 0, 9, 9, 9)).toBe(0); // from the inside
  });

  it('not when it passes it by, ends before it, or leads away from it', () => {
    expect(enters(0, 1, 2, 4, 1, 2)).toBeNull();
    expect(enters(0, 3, 0, 4, 3, 0)).toBeNull();
    expect(enters(0, 1, 0, 0.9, 1, 0)).toBeNull();
    expect(enters(0, 1, 0, -4, 1, 0)).toBeNull();
    expect(enters(0, 0, 0, 0, 0, 0)).toBeNull(); // (no way at all)
    expect(enters(2, 1, 0, 2, 1, 0)).toBe(0);
  });

  it("is where three's own ray finds it, for any two spots", () => {
    const random = mulberry32(5), spot = () => new THREE.Vector3(random() * 8 - 2, random() * 6 - 2, random() * 6 - 3);
    const box = new THREE.Box3(new THREE.Vector3(1, 0, -1), new THREE.Vector3(3, 2, 1)), hit = new THREE.Vector3();
    let met = 0;
    for (let i = 0; i < 500; i++) {
      const a = spot(), b = spot(), got = enters(a.x, a.y, a.z, b.x, b.y, b.z);
      if (box.containsPoint(a)) { expect(got).toBe(0); continue; }
      const at = new THREE.Ray(a, b.clone().sub(a).normalize()).intersectBox(box, hit);
      if (!at || at.distanceTo(a) > b.distanceTo(a)) { expect(got).toBeNull(); continue; }
      met++;
      expect(got! * b.distanceTo(a)).toBeCloseTo(at.distanceTo(a), 9);
    }
    expect(met).toBeGreaterThan(40);
  });
});
