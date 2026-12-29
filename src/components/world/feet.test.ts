// What the people of the homestead are drawn on: the ground as it lies there, and what somebody has laid on it.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { agentManager } from '@/ai/core/AgentManager';
import { COMPANION_ID, TAM_CONFIG } from '@/game/data/companion';
import { NPC_BY_ID } from '@/game/data/npcs';
import { worldEnv } from '@/game/env';
import { homeGroundY, layHomeGround } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, PlacedBuilding } from '@/game/types';
import { audio } from '@/lib/audio';
import { piece } from '@/testing/foe';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import Companion from './Companion';
import Merchant from './Merchant';
import Npc from './Npc';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../character/LoadoutGear', () => ({ default: () => null }));
vi.mock('./RiggedProp', () => ({ default: () => null }));

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
/** a low slab that one steps up on (metres high), and the land that it lies on */
const SLAB = 'gen_50_l420400', LOW = 0.42, LAND = 2;

let world: Mounted | null = null;
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: () => {} });
  layHomeGround(plate(0, LAND, 0, 200));
});
afterEach(async () => {
  await world?.unmount();
  world = null;
  agentManager.despawn(COMPANION_ID);
  layHomeGround(null);
  vi.restoreAllMocks();
});
const laid = (...buildings: PlacedBuilding[]) => useGameStore.setState({ buildings });
const drawn = (name: string) => world!.scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());

it('the farmer at the road stands on it, or on the slab that lies there', async () => {
  const { x, z, config } = NPC_BY_ID.farmer_alric;
  worldEnv.time = 0.5;
  world = await mountScene(createElement(Npc));
  await world.frames(1);
  expect(drawn(config.name).y).toBeCloseTo(LAND, 6);
  await world.change(() => laid(piece('slab', SLAB, x, z, { y: LAND })));
  await world.frames(1);
  expect(drawn(config.name).y).toBeCloseTo(LAND + LOW, 6);
});

it('Tam goes up on it, and down again behind it', async () => {
  laid(piece('slab', SLAB, 10, 0, { y: LAND }));
  useGameStore.setState({ companionRecruited: true });
  const tam = agentManager.spawn(COMPANION_ID, 'companion', 10, 8);
  world = await mountScene(createElement(Companion));
  const heights = [];
  for (const z of [8, 0, -8]) {
    tam.position.z = z;
    await world.frames(60);
    heights.push(drawn(TAM_CONFIG.name).y);
  }
  expect(heights).toEqual([LAND, LAND + LOW, LAND].map((y) => expect.closeTo(y, 6)));
});

it('the merchant goes on the ground, wherever the day finds him', async () => {
  world = await mountScene(createElement(Merchant));
  for (const time of [0.3, 0.5, 0.95]) {
    worldEnv.time = time;
    await world.frames(30);
    const { x, y, z } = drawn('Merchant');
    expect([time, y]).toEqual([time, expect.closeTo(homeGroundY(x, z), 6)]);
  }
});
