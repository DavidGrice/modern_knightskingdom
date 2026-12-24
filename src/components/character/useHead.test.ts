import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import { useHead } from './useHead';

let world: Mounted | null = null;
afterEach(async () => { await world?.unmount(); world = null; });

function Portrait({ rig }: { rig: RiggedMinifig | null }) {
  const head = useHead(rig);
  return head && createElement('primitive', { object: head });
}
/** somebody whose head with its hat is `wide` and from its chin to its top `high` metres, turned aside as he looks round */
const somebody = (wide: number, high: number) => {
  const rig = bareRig(), hat = new THREE.Mesh(new THREE.BoxGeometry(wide, high, 0.4));
  hat.position.set(0, high / 2 - 0.1, -0.1);
  rig.joints.head.add(hat);
  rig.joints.head.rotation.y = 1;
  return rig;
};

describe('a portrait', () => {
  it('has the head in the middle, looking out of it, and all of it to be seen, whatever is on it', async () => {
    for (const [wide, high] of [[0.6, 0.8], [1.2, 0.5]]) {
      world = await mountScene(createElement(Portrait, { rig: somebody(wide, high) }));
      const { scene, camera } = world;
      camera.fov = 30; camera.aspect = 1; camera.updateProjectionMatrix();
      scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(1e-9);
      expect(box.getSize(new THREE.Vector3()).x).toBeCloseTo(wide, 6); // he looks ahead again
      const corner = new THREE.Vector3(box.max.x, box.max.y, box.max.z).project(camera), most = Math.max(corner.x, corner.y);
      expect(most).toBeLessThan(1);
      expect(most).toBeGreaterThan(0.6);
      await world.unmount();
      world = null;
    }
  });

  it('is empty until there is a figure', async () => {
    world = await mountScene(createElement(Portrait, { rig: null }));
    expect(world.scene.children).toEqual([]);
  });
});
