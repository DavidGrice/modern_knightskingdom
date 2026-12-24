import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import * as THREE from 'three';

vi.mock('../world/PropModel', async () => (await import('@/testing/scene')).props);
vi.mock('../world/RiggedProp', () => ({
  default: ({ assetId, fallback }: { assetId: string; fallback: React.ReactNode }) => createElement('group', { name: assetId }, fallback),
  fireProp: () => {},
}));

import { useEnemyStore } from '@/game/combat';
import { yawTo } from '@/game/facing';
import { layHomeGround } from '@/game/ground';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import CrewEngine from './CrewEngine';

let mounted: Mounted;
afterEach(async () => {
  await mounted.unmount();
  layHomeGround(null);
  useEnemyStore.getState().clear();
});

describe("a siege crew's engine, as it is drawn", () => {
  it('stands on the ground where it was set up and points where it is turned, wherever its man has gone', async () => {
    layHomeGround(plate(30, 4, 0, 20));
    useEnemyStore.getState().spawn('siegeCrew', 30, 0, true);
    const data = useEnemyStore.getState().enemies[0], engine = data.engine!;
    mounted = await mountScene(createElement(CrewEngine, { data, engine }));
    /** its place, and the way its front looks (+z, as the original's engines are modelled) */
    const drawn = () => {
      const model = mounted.scene.getObjectByName('oc6098b1')!;
      model.updateWorldMatrix(true, false);
      const at = model.getWorldPosition(new THREE.Vector3());
      return { at: at.toArray(), yaw: yawTo(at, model.localToWorld(new THREE.Vector3(0, 0, 1))) };
    };
    for (const mark of [{ x: 0, z: 0 }, { x: 30, z: 50 }, { x: 44, z: -9 }]) {
      engine.yaw = yawTo(engine, mark);
      data.mob.x += 5; // (chased off, say)
      await mounted.frames(1);
      expect(drawn()).toEqual({ at: [30, 4, 0], yaw: expect.closeTo(yawTo({ x: 30, z: 0 }, mark), 6) });
    }
    // its plain model stands in for it where the one with the moving arm cannot be had
    expect(mounted.scene.getObjectByName('oc6098b1')!.children[0].name).toMatch(/oc6098b1\.glb$/);
  });
});
