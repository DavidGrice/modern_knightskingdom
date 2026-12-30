import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { mountGround, unmountGround } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import Grounded from './Grounded';

let mounted: Mounted | null = null;
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  unmountGround();
  useGameStore.setState({ destination: null });
});
const stand = async (at: { x: number; y?: number; z: number; yaw?: number }) => {
  useGameStore.setState({ destination: 'template-02' });
  mounted = await mountScene(createElement(Grounded, { ...at, children: createElement('object3D', { name: 'piece' }) }));
  return mounted.scene.getObjectByName('piece')!;
};

describe('what stands in a visited world', () => {
  it('is on the ground at its spot, turned as it says, or at a height that it says itself', async () => {
    mountGround('template-02', plate(1300, 20, 1000, 100, 0.05));
    const piece = await stand({ x: 1309, z: 975.5, yaw: 1 });
    expect(piece.getWorldPosition(new THREE.Vector3()).toArray()).toEqual([1309, expect.closeTo(20 + 9 * 0.05, 3), 975.5]);
    expect(piece.parent!.rotation.y).toBe(1);
    await mounted!.unmount();
    expect((await stand({ x: 1309, y: 3, z: 975.5 })).getWorldPosition(new THREE.Vector3()).toArray()).toEqual([1309, 3, 975.5]);
  });

  it('comes up to the ground as soon as there is one: it loads after what stands on it', async () => {
    const piece = await stand({ x: 5, z: 0 });
    expect(piece.parent!.position.y).toBe(0);
    await mounted!.change(() => mountGround('template-02', plate(0, 7, 0, 10)));
    expect(piece.parent!.position.y).toBe(7);
  });
});
