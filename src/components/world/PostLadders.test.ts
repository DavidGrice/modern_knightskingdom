// The ladders by which guards get up to their posts, and the player after them: drawn where these climb.
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { postLadders } from '@/game/guardPost';
import { layHomeGround } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import type { Villager } from '@/game/types';
import { setWaterworks } from '@/game/waterworks';
import { audio } from '@/lib/audio';
import { mountScene, type Mounted } from '@/testing/scene';
import PostLadders from './PostLadders';

const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const TOWER = { id: 't1', type: 'tower', x: 20, z: 0, rot: 1, built: 1 } as const;
const game = () => useGameStore.getState();
const posted = (stationId?: string) => [{ id: 'g1', name: 'Ada', job: 'defender', level: 1, loadout: 'bow', world: null, stationId } as Villager];

let world: Mounted | null = null;
beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO as never);
  useGameStore.setState({ buildings: [TOWER], villagers: posted(TOWER.id), nodes: [], notify: () => {} } as never);
});
afterEach(async () => {
  await world?.unmount();
  world = null;
  setWaterworks([]);
  layHomeGround(null);
  vi.restoreAllMocks();
});
const drawn = () => world!.scene.children.map(({ position: { x, y, z } }) => ({ x, y, z }));
const climbed = () => postLadders(game()).map(({ x, y, z }) => ({ x, y, z }));

it('one at every post up on something that has a guard, and none where nobody is posted', async () => {
  world = await mountScene(createElement(PostLadders));
  expect(drawn()).toEqual(climbed());
  expect(drawn()).toHaveLength(1);
  await world.change(() => { useGameStore.setState({ villagers: posted() }); });
  expect(drawn()).toEqual([]);
});

it('goes elsewhere once there is water where it stood', async () => {
  world = await mountScene(createElement(PostLadders));
  const [was] = drawn(), ditch = [{ id: 'w1', x: was.x, z: was.z, halfX: 1, halfZ: 1 }];
  await world.change(() => {
    setWaterworks(ditch as never);
    useGameStore.setState({ waterworks: ditch } as never);
  });
  const [now] = drawn();
  expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeGreaterThan(1);
  expect(drawn()).toEqual(climbed());
});
