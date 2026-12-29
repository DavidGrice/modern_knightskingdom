// A guard who has a horse (game/riding.ts's stable): they are drawn in its saddle, and fight from there.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useEnemyStore } from '@/game/combat';
import { defenderState, resetDefenders } from '@/game/defenders';
import { worldEnv } from '@/game/env';
import { horses, registerHorse, stabledHorses } from '@/game/riding';
import { useGameStore } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { audio } from '@/lib/audio';
import { NOSE, SADDLE_Y } from '@/lib/horses';
import { mountScene, type Mounted } from '@/testing/scene';
import Defenders from './Defenders';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../character/LoadoutGear', () => ({ default: () => null }));
vi.mock('./RiggedProp', () => ({ default: ({ assetId }: { assetId: string }) => createElement('object3D', { name: assetId }) }));

const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const ADA = { id: 'g1', name: 'Ada', job: 'defender', level: 1, loadout: 'sword_shield', world: null } as Villager;

let world: Mounted;
/** Ada at her post, on the horse she has or on foot */
const onGuard = async () => { world = await mountScene(createElement(Defenders)); return defenderState[ADA.id]; };
const heightOf = (name: string) => world.scene.getObjectByName(name)?.getWorldPosition(new THREE.Vector3()).y;

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO as never);
  useGameStore.setState({ villagers: [ADA], notify: () => {} } as never);
  resetDefenders(new Set());
  worldEnv.time = 0.95; // the night watch
  registerHorse('herd', '/assets/props/creatures/l7339200.glb', -50, 8);
  stabledHorses.assigned[ADA.id] = 'herd';
});
afterEach(async () => {
  await world.unmount();
  useEnemyStore.getState().clear();
  delete stabledHorses.assigned[ADA.id];
  delete horses.herd;
  vi.restoreAllMocks();
});

it('is in the saddle of it', async () => {
  await onGuard();
  await world.frames(1);
  expect(heightOf('Ada')! - heightOf('l7339200')!).toBeCloseTo(SADDLE_Y, 9);
});

it('is on their feet without one', async () => {
  delete stabledHorses.assigned[ADA.id];
  await onGuard();
  await world.frames(1);
  expect([heightOf('Ada')! - world.scene.children[0].position.y, heightOf('l7339200')]).toEqual([0, undefined]);
});

it('leaves it at the foot of the ladder, and is up at the post on their own feet', async () => {
  const tower = { id: 't1', type: 'tower', x: 20, z: 0, rot: 1, built: 1 } as const;
  useGameStore.setState({ buildings: [tower], villagers: [{ ...ADA, stationId: tower.id }], nodes: [] } as never);
  const ada = await onGuard();
  await world.frames(30);
  const [foot] = ada.climb!.way.corners, herd = world.scene.getObjectByName('l7339200')!.getWorldPosition(new THREE.Vector3());
  expect(herd).toMatchObject({ x: foot.x, y: 0, z: foot.z });
  expect(heightOf('Ada')).toBeCloseTo(ada.postY, 9);
});

it('strikes over its head, a foe whom somebody on foot would have to go up to', async () => {
  const blows: boolean[] = [];
  for (const mounted of [true, false]) {
    if (!mounted) { await world.unmount(); delete stabledHorses.assigned[ADA.id]; }
    const ada = await onGuard();
    await world.change(() => {
      useEnemyStore.getState().clear();
      useEnemyStore.getState().spawn('bandit', ada.x + NOSE + 1, ada.z);
    });
    const foe = useEnemyStore.getState().enemies[0], { hp } = foe;
    await world.frames(1);
    blows.push(foe.hp < hp);
  }
  expect(blows).toEqual([true, false]);
});
