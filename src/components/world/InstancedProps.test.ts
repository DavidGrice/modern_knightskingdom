// F-21 · an instanced batch is culled against a sphere that holds its instances where they stand now (instancesSphere),
// not the one three works out once — the first time it culls the batch — and keeps however they move after.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { instancesSphere, type InstancedNode } from './InstancedProps';

/** a rock's body, as ResourceNodes.tsx bakes it: a dodecahedron stood half a metre up */
const rock = () => new THREE.DodecahedronGeometry(0.9).translate(0, 0.55, 0);
/** three of the Old Quarry's boulders at home (its ground stands at 150, 35); the first is the first back of a quarry
 *  mined out */
const QUARRY: InstancedNode[] = [
  { key: 'r0', x: 138, z: 48, y: 0, yaw: 0.4, scale: 1.1 },
  { key: 'r1', x: 150.5, z: 36, y: 0.2, yaw: 2.2, scale: 0.85 },
  { key: 'r2', x: 156, z: 24, yaw: 4.1, scale: 1 },
];
/** two of The Frozen Pass's rocks, a destination's, in the same world frame */
const PASS: InstancedNode[] = [
  { key: 'p0', x: 3103.8, z: 1543.5, yaw: 3.3, scale: 0.9 },
  { key: 'p1', x: 3098.3, z: 1543.9, yaw: 5.8, scale: 1.2 },
];
const placed = (n: InstancedNode) => new THREE.Matrix4().compose(
  new THREE.Vector3(n.x, n.y ?? 0, n.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), n.yaw),
  new THREE.Vector3(n.scale, n.scale, n.scale),
);
/** the view of a player stood 2.6 m west of `n` at eye height, looking straight at it — as he does to mine it (the
 *  game's camera: 70°, far 500 m) */
const lookingAt = (n: InstancedNode, from = new THREE.Vector3(n.x - 2.6, (n.y ?? 0) + 1.6, n.z)) => {
  const cam = new THREE.PerspectiveCamera(70, 16 / 10, 0.1, 500);
  cam.position.copy(from);
  cam.lookAt(n.x, (n.y ?? 0) + 0.5, n.z);
  cam.updateMatrixWorld(true);
  return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
};

describe("an instanced batch's culling sphere", () => {
  it('three works it out once, the first time it culls the batch, and keeps it: mounted again by the first boulder back, it held that one', () => {
    // the quarry mined out, its batch was taken down; the first boulder back mounts it again, and three's first cull of
    // it works out a sphere round that one
    const mesh = new THREE.InstancedMesh(rock(), new THREE.MeshBasicMaterial(), QUARRY.length);
    mesh.count = 1;
    mesh.setMatrixAt(0, placed(QUARRY[0]));
    mesh.updateMatrixWorld(true);
    const atLast = lookingAt(QUARRY[2]);
    expect(atLast.intersectsObject(mesh)).toBe(false);
    // the others come back to the batch; three keeps the sphere it had
    mesh.count = QUARRY.length;
    QUARRY.forEach((n, i) => mesh.setMatrixAt(i, placed(n)));
    expect(atLast.intersectsObject(mesh)).toBe(false); // the boulder he looks straight at to mine: culled, drawn nowhere
    expect(mesh.boundingSphere!.containsPoint(new THREE.Vector3(QUARRY[2].x, 0.5, QUARRY[2].z))).toBe(false);
    // set from where they stand, it is drawn
    mesh.boundingSphere = instancesSphere(mesh.geometry, QUARRY);
    expect(atLast.intersectsObject(mesh)).toBe(true);
  });

  it("and keeps home's when the batch's instances become a destination's rocks: never drawn there", () => {
    const mesh = new THREE.InstancedMesh(rock(), new THREE.MeshBasicMaterial(), QUARRY.length);
    QUARRY.forEach((n, i) => mesh.setMatrixAt(i, placed(n)));
    mesh.updateMatrixWorld(true);
    expect(lookingAt(QUARRY[2]).intersectsObject(mesh)).toBe(true); // at home, where three worked it out: drawn
    mesh.count = PASS.length;
    PASS.forEach((n, i) => mesh.setMatrixAt(i, placed(n)));
    expect(lookingAt(PASS[1]).intersectsObject(mesh)).toBe(false); // at The Frozen Pass: home's quarry, 3 km off
    mesh.boundingSphere = instancesSphere(mesh.geometry, PASS);
    expect(lookingAt(PASS[1]).intersectsObject(mesh)).toBe(true);
  });

  it('instancesSphere holds every vertex of every instance, where it stands, turned and scaled — and a batch far off is still culled', () => {
    const geometry = rock();
    const sphere = instancesSphere(geometry, QUARRY);
    const at = new THREE.Vector3();
    const pos = geometry.getAttribute('position');
    for (const n of QUARRY) {
      const m = placed(n);
      for (let i = 0; i < pos.count; i++) {
        at.fromBufferAttribute(pos, i).applyMatrix4(m);
        expect(sphere.distanceToPoint(at)).toBeLessThanOrEqual(1e-6);
      }
    }
    // the player at the homestead looking north, the quarry 150 m off to the east: culled, as it should be
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), QUARRY.length);
    mesh.updateMatrixWorld(true);
    mesh.boundingSphere = sphere;
    expect(lookingAt({ key: 'n', x: 0, z: -40, yaw: 0, scale: 1 }, new THREE.Vector3(0, 1.6, 0)).intersectsObject(mesh)).toBe(false);
  });

  it('is empty for no instances, and follows them as they change (a boulder mined out, one back)', () => {
    const geometry = rock();
    expect(instancesSphere(geometry, []).isEmpty()).toBe(true);
    const out = new THREE.Sphere();
    const all = instancesSphere(geometry, QUARRY, out).clone();
    const fewer = instancesSphere(geometry, QUARRY.slice(1), out);
    expect(fewer).toBe(out); // written into the sphere handed in: the batch keeps one object
    expect(fewer.radius).toBeLessThan(all.radius);
  });
});
