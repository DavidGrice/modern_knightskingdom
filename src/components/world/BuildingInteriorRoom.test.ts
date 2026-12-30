// The rooms one goes into, as they are drawn: that the light in them gets to where one stands.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
// (a flame is where it burns, and named by whether it gives light)
vi.mock('./LabFlame', () => ({ default: ({ position, light }: { position: [number, number, number]; light?: unknown }) => createElement('group', { position, name: light ? 'flame that shines' : 'flame' }) }));
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);

import { ROOFED } from '@/game/env';
import { INTERIORS, pocketFor } from '@/game/data/interiors';
import { useGameStore } from '@/game/store/gameStore';
import { mountScene, type Mounted } from '@/testing/scene';
import BuildingInteriorRoom from './BuildingInteriorRoom';

let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; useGameStore.setState({ interior: null, buildings: [] }); });

it.each(Object.keys(INTERIORS))('casts no shadow on all that is in it: %s', async (type) => {
  useGameStore.setState({ interior: 'one', buildings: [{ id: 'one', type, x: 0, z: 0, rot: 0, built: 1 }] });
  mounted = await mountScene(createElement(BuildingInteriorRoom));
  mounted.scene.updateMatrixWorld(true);
  const { x, z } = pocketFor(type, 'one'), casting: THREE.Mesh[] = [];
  let bricks = 0;
  mounted.scene.traverse((o) => { if (o instanceof THREE.InstancedMesh) bricks += o.count; if (o instanceof THREE.Mesh && o.castShadow) casting.push(o); });
  expect(bricks).toBeGreaterThan(100);
  // from over the middle of the floor nothing is in the way of the lamp, which is over the roof
  const up = new THREE.Raycaster(new THREE.Vector3(x, 2.2, z), new THREE.Vector3(...ROOFED.room.from).normalize());
  for (const mesh of casting) mesh.raycast = (Object.getPrototypeOf(mesh) as THREE.Mesh).raycast;
  expect(up.intersectObjects(casting, false)).toEqual([]);
});

it('the tavern has a fire in its fireplace, low between the cheeks of it, that lights the room', async () => {
  useGameStore.setState({ interior: 'one', buildings: [{ id: 'one', type: 'tavern', x: 0, z: 0, rot: 0, built: 1 }] });
  mounted = await mountScene(createElement(BuildingInteriorRoom));
  mounted.scene.updateMatrixWorld(true);
  const room = pocketFor('tavern', 'one'), { x, z } = INTERIORS.tavern.furniture.find(({ what }) => what === 'fireplace')!, at: THREE.Vector3[] = [];
  mounted.scene.traverse((o) => { if (o.name === 'flame that shines') at.push(o.getWorldPosition(new THREE.Vector3())); });
  const fires = at.filter((p) => Math.hypot(p.x - room.x - x, p.z - room.z - z) < 0.4);
  expect(fires).toHaveLength(1);
  expect(fires[0].y).toBeGreaterThan(0.1);
  expect(fires[0].y).toBeLessThan(0.6);
});
