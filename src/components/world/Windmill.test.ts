// The windmill as it stands: its sails turn, by the weather, and stand still while the game does.
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { MILL_AXLE } from '@/game/data/landmarkBuilds';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import Windmill from './Windmill';

let mounted: Mounted;
afterEach(async () => {
  await mounted.unmount();
  worldEnv.rain = 0;
  useGameStore.setState({ paused: false });
});
const sails = () => mounted.scene.getObjectByName('sails')!;
/** how far they turn in so many frames */
const turns = async (frames: number) => { const from = sails().rotation.z; await mounted.frames(frames); return (sails().rotation.z - from + 2 * Math.PI) % (2 * Math.PI); };

it('has its sails stand upright on the axle, and turn faster in a storm', async () => {
  mounted = await mountScene(createElement(Windmill, { id: 'w1' }));
  sails().rotation.z = 0;
  const { min, max } = boxOf(sails());
  expect([(min.x + max.x) / 2, (min.y + max.y) / 2]).toEqual([expect.closeTo(MILL_AXLE.x, 2), expect.closeTo(MILL_AXLE.y, 2)]);
  expect(max.y - min.y).toBeCloseTo(7, 1);
  expect(max.z - min.z).toBeLessThan(0.7);
  expect(min.z).toBeCloseTo(MILL_AXLE.z, 2); // (they are before the mill, not in it)
  const fine = await turns(10);
  worldEnv.rain = 1;
  await mounted.frames(300);
  const storm = await turns(10);
  expect(fine).toBeGreaterThan(0);
  expect(storm).toBeGreaterThan(4 * fine);
  useGameStore.setState({ paused: true });
  expect(await turns(10)).toBe(0);
});
