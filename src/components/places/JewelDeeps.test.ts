// The Jewel Deeps as they are drawn: the ground people stand on, down there and up here; what is seen from where; the dark.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { landAt, OVER, YARD } from '@/game/deeps/land';
import { CHAMBERS, heightOf, LAKE, STUD, TOWER } from '@/game/deeps/plan';
import { worldEnv } from '@/game/env';
import { mountScene, type Mounted } from '@/testing/scene';
import JewelDeeps from './JewelDeeps';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('../world/useRippleTexture', async () => {
  const { Texture } = await import('three');
  return { useRippleTexture: () => new Texture() };
});
vi.mock('../world/LabFlame', () => ({ default: () => null }));

let mounted: Mounted;
beforeEach(async () => { mounted = await mountScene(createElement(JewelDeeps)); });
afterEach(async () => { await mounted.unmount(); });

const lookFrom = async (x: number, y: number, z: number) => { mounted.camera.position.set(x * STUD, y, z * STUD); await mounted.frames(2); };
/** how many bricks of all there are that whoever looks from a spot has drawn: those of the open and the deep part have a parent
 *  that is hidden or not */
function drawn(): number {
  let n = 0;
  mounted.scene.traverseVisible((o) => { if (o instanceof THREE.InstancedMesh) n += o.count; });
  return n;
}

it('has one floor in the mine and no hill over it to stand on, and land all round', () => {
  const ground = mounted.scene.getObjectByName('ground')!, down = new THREE.Vector3(0, -1, 0);
  mounted.scene.updateMatrixWorld(true);
  const under = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x * STUD, 60, z * STUD), down).intersectObject(ground, true).map(({ point }) => point.y);
  for (const { x, z, floor } of [CHAMBERS.hall, CHAMBERS.ruby, CHAMBERS.sapphire, CHAMBERS.diamond]) expect(under(x + 5.3, z + 4.3)).toEqual([expect.closeTo(heightOf(floor), 6)]);
  expect(under(CHAMBERS.hall.x, -90)).toEqual([]);                     // (in the rock)
  expect(under(20.3, YARD.d - 20.3)[0]).toBeCloseTo(heightOf(0), 6);   // (in the quarry)
  expect(under(OVER.x - 60, -100)[0]).toBeCloseTo(landAt(OVER.x - 60, -100), 0);
  let instanced = 0;
  ground.traverse((o) => { if (o instanceof THREE.InstancedMesh) instanced++; });
  expect(instanced).toBe(0); // (no brick is ground)
});

it('draws the open or the deep, whichever one is in; both at the mouth, and for whoever looks down the shaft', async () => {
  const { turning, sapphire } = CHAMBERS;
  await lookFrom(turning.x, 2, 40);
  const open = drawn();
  expect(worldEnv.under).toBe(0);
  await lookFrom(sapphire.x, heightOf(sapphire.floor) + 2, sapphire.z);
  const deep = drawn();
  expect(worldEnv.under).toBe(1);
  await lookFrom(turning.x, 2, -16);
  expect(drawn()).toBeGreaterThan(Math.max(open, deep) + 1000);
  expect(worldEnv.under).toBeGreaterThan(0);
  expect(worldEnv.under).toBeLessThan(1);
  await lookFrom(TOWER.x + 12, heightOf(LAKE.floor) + 20, TOWER.z);
  expect(worldEnv.under).toBe(0);
  expect(drawn()).toBeGreaterThan(Math.max(open, deep) + 1000);
});

it('leaves no dark behind when somebody goes away from down there', async () => {
  await lookFrom(LAKE.x, heightOf(LAKE.floor) + 2, LAKE.z);
  expect(worldEnv.under).toBe(1);
  await mounted.unmount();
  expect(worldEnv.under).toBe(0);
  mounted = await mountScene(createElement(JewelDeeps));
});

it('has its crystals drawn before all that one sees through, or they would show in front of the jewels heaped before them', () => {
  const nearlySolid: number[] = [];
  mounted.scene.traverse((o) => {
    const { material, renderOrder } = o as THREE.InstancedMesh;
    if (o instanceof THREE.InstancedMesh && (material as THREE.Material).transparent && (material as THREE.Material).depthWrite) nearlySolid.push(renderOrder);
  });
  expect(nearlySolid.length).toBeGreaterThan(0);
  for (const order of nearlySolid) expect(order).toBeLessThan(0);
});
