// The chapel as it stands: its bell hangs from the floor of the spire, and swings and rings when the work is done.
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { CHAPEL_BELL } from '@/game/data/landmarkBuilds';
import { WORK_END } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { audio } from '@/lib/audio';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import Chapel from './Chapel';

let mounted: Mounted;
const { time } = worldEnv;
afterEach(async () => { await mounted.unmount(); worldEnv.time = time; vi.restoreAllMocks(); });

it('rings when the work is done, where it stands, and hangs still again after it', async () => {
  const rings = vi.spyOn(audio, 'ringBell').mockImplementation(() => {});
  worldEnv.time = WORK_END - 0.001;
  mounted = await mountScene(createElement(Chapel, { id: 'c1', type: 'chapel', x: 12, z: -6, rot: 0, built: 1 }));
  const bell = mounted.scene.getObjectByName('bell')!, { min, max } = boxOf(bell);
  expect(max.y).toBeCloseTo(CHAPEL_BELL.y, 2);
  expect(max.y - min.y).toBeGreaterThan(0.8);
  await mounted.frames(20);
  expect([rings.mock.calls.length, bell.rotation.z]).toEqual([0, 0]);
  worldEnv.time = WORK_END + 0.0001;
  await mounted.frames(40);
  expect(rings.mock.calls).toEqual([[12, -6]]);
  expect(Math.abs(bell.rotation.z)).toBeGreaterThan(0.05);
  await mounted.frames(1500);
  expect(rings).toHaveBeenCalledTimes(1);
  expect(Math.abs(bell.rotation.z)).toBeLessThan(1e-9);
});
