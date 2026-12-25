// F-21 · an instanced batch is culled against a sphere that holds its instances where they stand now (instancesSphere),
// not the one three works out once — the first time it culls the batch — and keeps however they move after.
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { UNIT } from '@/lib/scale';
import { tall } from '@/testing/pieces';
import { mountScene } from '@/testing/scene';
import { capacityFor, InstancedProp, instancesSphere, placeInstances, type InstancedNode } from './InstancedProps';

/** every model is a crate here, 16 by 24 units and 12 high, its heights growing downwards as in the files */
vi.mock('@/game/models', async () => {
  const { BoxGeometry, Group, Mesh } = await import('three');
  const crate = new Group().add(new Mesh(new BoxGeometry(16, 12, 24).translate(100, -6, 40)));
  return { useModel: () => crate };
});

/** a rock's body, as ResourceNodes.tsx bakes it: a dodecahedron stood half a metre up */
const rock = () => new THREE.DodecahedronGeometry(0.9).translate(0, 0.55, 0);
/** three of the Old Quarry's boulders at home (its ground stands at 150, 35); the first is the first back of a quarry
 *  mined out */
const QUARRY: InstancedNode[] = [
  { x: 138, z: 48, y: 0, yaw: 0.4, scale: 1.1 },
  { x: 150.5, z: 36, y: 0.2, yaw: 2.2, scale: 0.85 },
  { x: 156, z: 24, yaw: 4.1, scale: 1 },
];
/** two of The Frozen Pass's rocks, a destination's, in the same world frame */
const PASS: InstancedNode[] = [
  { x: 3103.8, z: 1543.5, yaw: 3.3, scale: 0.9 },
  { x: 3098.3, z: 1543.9, yaw: 5.8, scale: 1.2 },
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
    expect(lookingAt({ x: 0, z: -40, yaw: 0, scale: 1 }, new THREE.Vector3(0, 1.6, 0)).intersectsObject(mesh)).toBe(false);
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

describe('a batch of a model', () => {
  it('draws it in the size it has beside a minifigure, or as tall as the catalogue has the piece, at each of its nodes', async () => {
    for (const [height, unit] of [[undefined, UNIT], [tall(3), 3 / 12]] as const) {
      const world = await mountScene(createElement(InstancedProp, { url: 'crate.glb', nodes: [{ x: 5, y: 1, z: 7, yaw: 0, scale: 2 }], height }));
      const [batch] = world.scene.children as THREE.InstancedMesh[], { min, max } = new THREE.Box3().setFromObject(batch), [w, h, d] = [16, 12, 24].map((v) => 2 * v * unit);
      expect([...min, ...max]).toEqual([5 - w / 2, 1, 7 - d / 2, 5 + w / 2, 1 + h, 7 + d / 2].map((v) => expect.closeTo(v, 5)));
      await world.unmount();
    }
  });
});

describe('a batch is written when its nodes change, and only then', () => {
  const batch = (rows = 32) => new THREE.InstancedMesh(rock(), new THREE.MeshBasicMaterial(), rows);
  const row = (mesh: THREE.InstancedMesh, i: number) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return m.elements; };
  const tint = (mesh: THREE.InstancedMesh, i: number) => { const c = new THREE.Color(); mesh.getColorAt(i, c); return `#${c.getHexString()}`; };

  it('each node gets its row, the batch draws as many as there are, and it is culled where they stand', () => {
    const mesh = batch();
    placeInstances(mesh, QUARRY);
    expect(mesh.count).toBe(QUARRY.length);
    QUARRY.forEach((n, i) => placed(n).elements.forEach((e, k) => expect(row(mesh, i)[k]).toBeCloseTo(e, 4)));
    expect(mesh.boundingSphere).toEqual(instancesSphere(mesh.geometry, QUARRY));
    // one mined out: one row fewer, the rows closed up, the same buffer
    const buffer = mesh.instanceMatrix.array;
    placeInstances(mesh, QUARRY.slice(1));
    expect(mesh.count).toBe(QUARRY.length - 1);
    expect(row(mesh, 0)[12]).toBeCloseTo(QUARRY[1].x, 4);
    expect(mesh.instanceMatrix.array).toBe(buffer);
    expect(mesh.boundingSphere).toEqual(instancesSphere(mesh.geometry, QUARRY.slice(1)));
  });

  it('asks for its rows to be uploaded once each time it is written', () => {
    const mesh = batch();
    const before = mesh.instanceMatrix.version;
    placeInstances(mesh, QUARRY);
    expect(mesh.instanceMatrix.version).toBe(before + 1);
  });

  it('tints each node as it says, white where it says nothing (every batch has tints: one shader for all of them)', () => {
    const mesh = batch();
    placeInstances(mesh, [QUARRY[0], { ...QUARRY[1], color: '#dc9a4d' }]);
    expect([tint(mesh, 0), tint(mesh, 1)]).toEqual(['#ffffff', '#dc9a4d']);
    placeInstances(mesh, QUARRY);
    expect([0, 1, 2].map((i) => tint(mesh, i))).toEqual(['#ffffff', '#ffffff', '#ffffff']);
  });

  it('reserves its rows in steps, so that a plot planted and watered does not outgrow it', () => {
    expect([1, 19, 24, 32].map(capacityFor)).toEqual([32, 32, 32, 32]);
    expect([33, 64, 65, 900].map(capacityFor)).toEqual([64, 64, 128, 1024]);
  });
});
