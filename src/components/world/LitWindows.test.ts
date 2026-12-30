// The light in the windows of a house: when there is one, and that it is where the windows are.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);

import { layOut } from '@/game/data/builds';
import { HUT } from '@/game/data/farmBuilds';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { resetVillagerMobs, villagerMobs } from '@/game/villagerMobs';
import { mountScene, type Mounted } from '@/testing/scene';
import Buildings from './Buildings';
import { glowOf } from './LitWindows';

let world: Mounted;
const hut = (id: string, x: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type: 'hut', x, z: 10, rot: 1, built: 1, ...more });
/** where there is light in the windows of a house (its x) */
async function lit() {
  await world.frames(1);
  const on: number[] = [];
  world.scene.traverse((thing) => { if (thing.name === 'lit windows' && thing.visible) on.push(Math.round(thing.getWorldPosition(new THREE.Vector3()).x)); });
  return on;
}

beforeEach(async () => {
  resetVillagerMobs();
  useGameStore.setState({ destination: null, buildings: [hut('h1', 0), hut('h2', 20), hut('site', 40, { built: 0.5 }), { ...hut('b1', 60), type: 'bed' }] });
  world = await mountScene(createElement(Buildings));
});
afterEach(async () => {
  await world.unmount();
  resetVillagerMobs();
  worldEnv.night = 0;
});

it('is lit by night, as long as somebody is in', async () => {
  villagerMobs.v1 = { x: 20, z: 12, indoors: 'h2' };
  expect(await lit()).toEqual([]);
  worldEnv.night = 1;
  expect(await lit()).toEqual([20]);
  delete villagerMobs.v1.indoors;
  expect(await lit()).toEqual([]);
});

it('falls out of each window on what is before the house, and not into it', async () => {
  villagerMobs.v1 = { x: 20, z: 12, indoors: 'h2' };
  worldEnv.night = 1;
  await world.frames(1);
  world.scene.updateMatrixWorld(true);
  const spills: THREE.Object3D[] = [];
  world.scene.traverseVisible((thing) => { if (thing.name === 'shine') spills.push(thing); });
  expect(spills).toHaveLength(2);
  const panes = new THREE.Box3().setFromObject(spills[0].parent!), at = spills.map((spill) => spill.getWorldPosition(new THREE.Vector3()));
  for (const spot of at) {
    expect(panes.distanceToPoint(spot)).toBeGreaterThan(0.3);
    expect(panes.distanceToPoint(spot)).toBeLessThan(0.7);
  }
  expect(at[0].distanceTo(at[1])).toBeGreaterThan(panes.getSize(new THREE.Vector3()).length() * 0.9);
});

it('is in the frames of its windows, on both sides of the house, and in nothing that has none', () => {
  const box = new THREE.Box3().setFromBufferAttribute(glowOf('hut')!.getAttribute('position') as THREE.BufferAttribute);
  const windows = layOut(HUT).bricks.filter(({ what }) => what.startsWith('windows_doors/')), half = 4 * HUT.unit;
  expect(windows).toHaveLength(2);
  const [left, right] = windows.map(({ x }) => x).sort((a, b) => a - b);
  expect([box.min.x > left - half, box.max.x < right + half, box.min.y > windows[0].y, box.max.y < windows[0].y + 25.6 * HUT.unit]).toEqual([true, true, true, true]);
  expect([box.min.z, box.max.z].map((z) => Math.abs(z - windows[0].z) < 8 * HUT.unit)).toEqual([true, true]);
  expect([glowOf('stable'), glowOf('campfire')]).toEqual([null, null]);
});
