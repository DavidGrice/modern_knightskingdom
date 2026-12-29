// The homestead's horses as they are drawn: in the stable, on its straw, and back in the meadow without it.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { worldEnv } from '@/game/env';
import { horses, resetRiding, stabledHorses } from '@/game/riding';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig } from '@/game/types';
import { audio } from '@/lib/audio';
import { mountScene, type Mounted } from '@/testing/scene';
import Wildlife from './Wildlife';

vi.mock('./RiggedProp', () => ({ default: ({ assetId, gaitSpeed }: { assetId: string; gaitSpeed: number }) => createElement('object3D', { name: assetId, userData: { gaitSpeed } }) }));
vi.mock('./PropModel', () => ({ default: () => null, useProp: () => new THREE.Object3D() }));
vi.mock('../fps/PlayerController', async () => ({ playerState: (await import('@/game/playerState')).playerState }));

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
let world: Mounted;
/** the horses that are drawn at home, by where they are */
const drawn = () => {
  const all: { x: number; y: number; z: number; gait: number }[] = [];
  world.scene.traverse((o) => {
    if (o.userData.gaitSpeed === undefined) return;
    const { x, y, z } = o.getWorldPosition(new THREE.Vector3());
    all.push({ x, y, z, gait: o.userData.gaitSpeed });
  });
  return all;
};

beforeEach(async () => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO);
  resetRiding();
  stabledHorses.ids = ['horse1'];
  useGameStore.setState({ buildings: [{ id: 'b1', type: 'stable', x: 0, y: 0, z: -20, rot: 0, built: 1, world: null }] });
  world = await mountScene(createElement(Wildlife));
});
afterEach(async () => {
  await world.unmount();
  stabledHorses.ids = [];
  for (const id in horses) delete horses[id];
  vi.restoreAllMocks();
});

it('one that is stabled stands on the straw of its stall, and grazes on the grass again when the stable is gone', async () => {
  await world.frames(3);
  const inIt = () => drawn().filter(({ x, z }) => Math.hypot(x, z + 20) < 2);
  expect(drawn()).toHaveLength(4);
  expect(inIt()).toEqual([expect.objectContaining({ y: expect.closeTo(0.14, 5), gait: 0 })]);
  await world.change(() => useGameStore.setState({ buildings: [] }));
  await world.frames(1);
  expect(inIt()).toEqual([expect.objectContaining({ y: 0 })]);
  // (it goes on from there, some day)
  horses.horse1.pause = 0;
  await world.frames(40);
  expect(Math.max(...drawn().map(({ gait }) => gait))).toBeGreaterThan(0.5);
});

it('no wild falcon is heard by whoever is down in a mine, but one that has been tamed is with them there', async () => {
  const cries = async (under: number, falconTamed: boolean) => {
    Object.assign(worldEnv, { under, night: 0 });
    await world.change(() => useGameStore.setState({ falconTamed }));
    vi.mocked(audio.play).mockClear();
    await world.frames(1200, 0.1);
    return vi.mocked(audio.play).mock.calls.filter(([sound]) => sound === 'falcon').length;
  };
  expect(await cries(0, false)).toBeGreaterThan(0);
  expect(await cries(1, false)).toBe(0);
  expect(await cries(1, true)).toBeGreaterThan(0);
  worldEnv.under = 0;
});
