import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { GUILDS } from '@/game/data/guilds';
import { mountGround, unmountGround } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import GuildHalls from './GuildHalls';

let mounted: Mounted | null = null;
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  unmountGround();
});

describe('the guild halls', () => {
  it('stand each in the world its guild lives in, on the ground there, open to the side the hall looks to', async () => {
    for (const { name, world, hall } of GUILDS) {
      useGameStore.setState({ destination: world });
      mountGround(world, plate(hall.x, 12, hall.z, 50));
      mounted = await mountScene(createElement(GuildHalls));
      mounted.scene.updateMatrixWorld(true);
      /** how far a thing is before the middle of the hall, the way it looks, and how far to its left */
      const from = (o: THREE.Object3D) => {
        const p = o.getWorldPosition(new THREE.Vector3()), dx = p.x - hall.x, dz = p.z - hall.z;
        return { ahead: -dx * Math.sin(hall.yaw) - dz * Math.cos(hall.yaw), left: -dx * Math.cos(hall.yaw) + dz * Math.sin(hall.yaw), y: p.y };
      };
      const poles: THREE.Object3D[] = [], wares: THREE.Object3D[] = [];
      let plinth!: THREE.Object3D;
      mounted.scene.traverse((o) => {
        if (o instanceof THREE.Mesh && o.geometry.type === 'CylinderGeometry') poles.push(o);
        if (o instanceof THREE.Mesh && o.geometry.type === 'BoxGeometry') plinth = o;
        if (o.name.startsWith('/assets/props/')) wares.push(o);
      });
      expect(new THREE.Box3().setFromObject(plinth).min.y, name).toBeCloseTo(12, 4);
      expect(poles.map((p) => Math.sign(from(p).left)).sort(), name).toEqual([-1, 1]);
      expect(poles.every((p) => from(p).ahead > 1.5), name).toBe(true);
      expect(wares, name).toHaveLength(2);
      expect(wares.every((p) => from(p).ahead < 0 && from(p).y > 12.2), name).toBe(true);
      await mounted.unmount();
      mounted = null;
    }
  });

  it('are drawn nowhere else', async () => {
    for (const destination of [null, 'template-01', 'dungeon']) {
      useGameStore.setState({ destination });
      mounted = await mountScene(createElement(GuildHalls));
      expect(mounted.scene.children, `${destination}`).toHaveLength(0);
      await mounted.unmount();
      mounted = null;
    }
  });
});
