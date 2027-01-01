// What moves by the water: the wheel of the mill turns, the gulls fly round the mast of the ship by day, and the water of an aqueduct falls.
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./useRippleTexture', async () => { const { Texture } = await import('three'); return { useRippleTexture: () => new Texture() }; });

import { FALLING } from '@/game/data/cityBuilds';
import { MAST, WHEEL_WIDE } from '@/game/data/harborBuilds';
import { sizeFor } from '@/game/data/buildables';
import { WHEEL_AT } from '@/game/data/townBuilds';
import { worldEnv } from '@/game/env';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import River from './River';
import TradeShip from './TradeShip';
import Waterfall from './Waterfall';
import Watermill from './Watermill';

let mounted: Mounted;
const before = { rain: worldEnv.rain, night: worldEnv.night };
afterEach(async () => { await mounted.unmount(); Object.assign(worldEnv, before); });

it('the wheel stands upright behind the mill, over the water, and turns faster in the rain', async () => {
  worldEnv.rain = 0;
  mounted = await mountScene(createElement(Watermill));
  const wheel = mounted.scene.getObjectByName('wheel')!, { min, max } = boxOf(wheel);
  expect([max.y - min.y, max.x - min.x]).toEqual([expect.closeTo(WHEEL_WIDE, 1), expect.closeTo(WHEEL_WIDE, 1)]);
  expect(max.z).toBeLessThanOrEqual(WHEEL_AT.z + 0.11);
  expect(max.z - min.z).toBeLessThan(0.9);
  const turns = async () => { const from = wheel.rotation.z; await mounted.frames(20); return (wheel.rotation.z - from + 2 * Math.PI) % (2 * Math.PI); };
  const fine = await turns();
  worldEnv.rain = 1;
  await mounted.frames(900);
  expect([fine > 0, (await turns()) > 1.5 * fine]).toEqual([true, true]);
});

it('three gulls fly over the ship by day, and none by night', async () => {
  worldEnv.night = 0;
  worldEnv.rain = 0;
  mounted = await mountScene(createElement(TradeShip));
  await mounted.frames(5);
  const gulls = mounted.scene.getObjectByName('gulls')!, [one] = gulls.children, from = one.position.clone();
  expect(gulls.children).toHaveLength(3);
  for (const { position } of gulls.children) expect(position.y).toBeGreaterThan(MAST);
  await mounted.frames(20);
  expect([gulls.visible, one.position.distanceTo(from) > 0.2]).toEqual([true, true]);
  worldEnv.night = 1;
  await mounted.frames(1);
  expect(gulls.visible).toBe(false);
});

it('the water of a river and of its end is within its banks', async () => {
  for (const end of [false, true]) {
    mounted = await mountScene(createElement(River, { end }));
    const { min, max } = boxOf(mounted.scene), [wide, deep] = sizeFor(end ? 'river_end' : 'river', 0);
    expect([max.x - min.x, max.z - min.z]).toEqual([expect.closeTo(wide, 1), expect.closeTo(deep, 1)]);
    if (!end) await mounted.unmount();
  }
});

it('the water falls from the spout of the aqueduct into its basin, without a gap', async () => {
  mounted = await mountScene(createElement(Waterfall));
  const planes: { max: number; min: number; z: number }[] = [];
  mounted.scene.traverse((o) => { if ((o as { geometry?: { type?: string } }).geometry?.type === 'PlaneGeometry') { const { min, max } = boxOf(o); planes.push({ min: min.y, max: max.y, z: max.z }); } });
  planes.sort((a, b) => b.max - a.max);
  expect([planes[0].max, planes.at(-1)!.min]).toEqual([expect.closeTo(FALLING.top, 2), expect.closeTo(FALLING.low, 2)]);
  planes.slice(1).forEach((p, i) => expect(p.max).toBeCloseTo(planes[i].min, 2));
  expect(Math.max(...planes.map(({ z }) => z))).toBeLessThan(FALLING.pool.z);
});
