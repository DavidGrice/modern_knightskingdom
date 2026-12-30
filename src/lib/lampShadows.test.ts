// What of the world is drawn for the shadows of a lamp: what stands in its light, and no more.
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Faces, Few, standsIn } from './lampShadows';

const AT = new THREE.Vector3(10, 2, 0), BRICK = new THREE.BoxGeometry(1, 1, 1);
/** a row of bricks along x, one a metre */
function row(many: number): THREE.InstancedMesh {
  const wall = new THREE.InstancedMesh(BRICK, new THREE.MeshBasicMaterial(), many);
  for (let i = 0; i < many; i++) wall.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, 0, 0));
  return wall;
}
/** where the bricks are that are drawn (x, in the world) */
const drawn = (few: THREE.InstancedMesh | null) => (few ? Array.from({ length: few.count }, (_, i) => {
  const at = new THREE.Matrix4();
  few.getMatrixAt(i, at);
  return at.premultiply(few.matrixWorld).elements[12];
}) : []);

it('stands in the light of a lamp what any part of is within its reach, be it all the bricks of a castle, but for the land itself', () => {
  const box = (x: number, size = 1, material: THREE.Material = new THREE.MeshStandardMaterial()) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), material);
    mesh.position.x = x;
    mesh.updateMatrixWorld();
    return mesh;
  };
  expect([box(10), box(14), box(20), box(10, 200)].map((mesh) => standsIn(mesh, AT, 4))).toEqual([true, true, false, true]);
  const grass = new THREE.MeshLambertMaterial();
  expect([box(10, 200, grass), box(10, 20, grass)].map((mesh) => standsIn(mesh, AT, 4))).toEqual([false, true]); // (a small hill does)
  expect(standsIn(row(500), AT, 4)).toBe(true);
});

it('has no flag throw a shadow, which would wave in it', () => {
  const flag = new THREE.Mesh(BRICK.clone().setAttribute('sway', new THREE.BufferAttribute(new Float32Array(4 * 24), 4)));
  flag.position.copy(AT);
  flag.updateMatrixWorld();
  expect(standsIn(flag, AT, 4)).toBe(false);
});

it('picks out of a batch the few that stand in the light, wherever the batch lies', () => {
  const wall = row(400), few = new Few(wall);
  const near = drawn(few.pick(AT, 4));
  expect([near[0], near.at(-1)]).toEqual([6, 14].map((x) => expect.closeTo(x, -0.5)));
  expect(near.length).toBeLessThan(13);
  wall.matrixWorld.makeRotationY(Math.PI / 2).setPosition(10, 0, 50); // (now it goes north, past the lamp)
  const other = few.pick(AT, 4)!;
  expect(drawn(other).every((x) => Math.abs(x - 10) < 1e-6)).toBe(true);
  expect(other.count).toBeLessThan(13);
  expect(few.pick(new THREE.Vector3(200, 0, 0), 4)).toBeNull();
});

it('looks again only when the lamp has gone a step, or the batch is another', () => {
  const wall = row(400), few = new Few(wall), first = few.pick(AT, 4)!, { version } = first.instanceMatrix;
  expect(few.pick(AT.clone().setX(10.2), 4)!.instanceMatrix.version).toBe(version);
  expect(few.pick(AT.clone().setX(13), 4)!.instanceMatrix.version).toBeGreaterThan(version);
  for (let i = 0; i < 400; i++) wall.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, 300));
  wall.instanceMatrix.needsUpdate = true;
  expect(few.pick(AT.clone().setX(13), 4)).toBeNull();
});

it('picks the faces near the lamp out of something as large as a castle, and leaves its corners alone', () => {
  const plain = new THREE.PlaneGeometry(200, 200, 100, 100).rotateX(-Math.PI / 2), whole = new THREE.Mesh(plain), faces = new Faces(whole);
  whole.scale.setScalar(0.5);
  whole.position.x = 40;
  whole.updateMatrixWorld();
  const near = faces.pick(AT, 4)!, { index, attributes: { position } } = near.geometry, seen = Array.from(index!.array, (i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(near.matrixWorld));
  expect(position).toBe(plain.attributes.position);
  // (the lamp is 2 m up and may go 3 on before this is done anew, so the faces reach that much farther)
  expect(Math.max(...seen.map((at) => Math.hypot(at.x - 10, at.z)))).toBeLessThan(9);
  expect(seen.length).toBeGreaterThan(3 * 2 * Math.PI * 6 ** 2);
  expect(faces.pick(AT.clone().setX(12), 4)).toBe(near);
  expect(faces.pick(new THREE.Vector3(-30, 2, 0), 4)).toBeNull(); // (it ends at -10)
  expect(plain.attributes.position).toBe(position);
  const loose = new Faces(new THREE.Mesh(plain.toNonIndexed()));
  expect(loose.pick(AT, 4)!.geometry.index!.count).toBeLessThan(1000);
});

it('has colors if the batch has, though nobody sees them, so that both are drawn by one program', () => {
  const wall = row(400);
  expect(new Few(wall).pick(AT, 4)!.instanceColor).toBeNull();
  wall.setColorAt(399, new THREE.Color());
  const few = new Few(wall).pick(AT, 4)!;
  expect(few.instanceColor!.count).toBe(few.instanceMatrix.count);
});

it('draws the bricks in the shape they have now, not in one that is gone', () => {
  const wall = row(400), few = new Few(wall);
  few.pick(AT, 4);
  wall.geometry = new THREE.BoxGeometry(1, 2, 1);
  expect(few.pick(AT, 4)!.geometry).toBe(wall.geometry);
});
