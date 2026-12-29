// The pickaxe, whose head is the horns of a helmet, turned over: they lean forward on that, and must not on the shaft.
import { createElement } from 'react';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';

/** the ends of the horns on their helmet, and what is between them, in units of the original's files (moulds.test.ts has them) */
const HORNS = vi.hoisted(() => [[-11.6, 22.4, 8.4], [12.2, 22.4, 8.4], [0.3, 15.9, 4.4]]);
vi.mock('@/lib/rig/moulds', () => ({
  loadShaft: async () => new THREE.Mesh(),
  loadMould: async () => new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(HORNS.map((at) => new THREE.Vector3(...at).multiplyScalar(UNIT)))),
}));

import { meshesOf } from '@/lib/meshesOf';
import { UNIT } from '@/lib/scale';
import { mountScene } from '@/testing/scene';
import { Pickaxe } from './tools';

it('has a point to the front and one to the back, as low as each other and lower than its middle, and none to a side', async () => {
  const { scene, unmount } = await mountScene(createElement(Pickaxe));
  scene.updateMatrixWorld(true);
  const horns = meshesOf(scene).find(({ geometry }) => geometry.getAttribute('position')?.count === HORNS.length)!;
  const [one, other, middle] = HORNS.map((_, i) => new THREE.Vector3().fromBufferAttribute(horns.geometry.getAttribute('position'), i).applyMatrix4(horns.matrixWorld).divideScalar(UNIT));
  for (const { x, y } of [one, other]) expect([Math.abs(x) < 0.5, middle.y - y > 6], `${x} ${y}`).toEqual([true, true]);
  expect([Math.sign(one.z * other.z), Math.abs(middle.x) < 0.5]).toEqual([-1, true]);
  await unmount();
});
