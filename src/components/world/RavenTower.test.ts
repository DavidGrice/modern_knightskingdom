// The tower as it stands, with its ravens: they sit in the loft by night, take turns to fly by day, and one is gone that was sent.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { PERCHES } from '@/game/data/landmarkBuilds';
import { shapeOf } from '@/game/data/shapes';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { mountScene, type Mounted } from '@/testing/scene';
import RavenTower from './RavenTower';

let mounted: Mounted;
const { night, dayCount } = worldEnv;
afterEach(async () => { await mounted.unmount(); Object.assign(worldEnv, { night, dayCount }); useGameStore.setState({ landmarks: {} }); });
const birds = () => mounted.scene.getObjectByName('ravens')!.children;
const offPerch = () => birds().map((bird, i) => bird.position.distanceTo(new THREE.Vector3(PERCHES[i].x, PERCHES[i].y, PERCHES[i].z)));

it('has them on their perches by night, and one in the air by day, clear of the tower', async () => {
  worldEnv.night = 1;
  mounted = await mountScene(createElement(RavenTower));
  await mounted.frames(200);
  expect(offPerch()).toEqual([0, 0, 0].map((v) => expect.closeTo(v, 6)));
  worldEnv.night = 0;
  let most = 0;
  for (let i = 0; i < 40; i++) {
    await mounted.frames(20);
    const off = offPerch();
    expect(off.filter((far) => far > 0.01).length).toBeLessThanOrEqual(1);
    most = Math.max(most, ...off);
  }
  expect(most).toBeGreaterThan(6);
});

it('is one raven short while that is out for help', async () => {
  worldEnv.dayCount = 12;
  useGameStore.setState({ landmarks: { raven: { day: 12, to: 'template-08' } } });
  mounted = await mountScene(createElement(RavenTower));
  await mounted.frames(3);
  expect(birds().filter(({ visible }) => visible)).toHaveLength(2);
  worldEnv.dayCount = 13;
  await mounted.frames(3);
  expect(birds().filter(({ visible }) => visible)).toHaveLength(3);
});

it('has perches on the floor of the loft, under its roof', () => {
  const { blocks } = shapeOf('raven_tower');
  for (const { x, y, z } of PERCHES) {
    const over = blocks.filter(([x0, , z0, x1, , z1]) => x0 < x && x < x1 && z0 < z && z < z1);
    expect(over.some(([, , , , top]) => Math.abs(top - y) < 0.08), 'a floor').toBe(true);
    expect(over.some(([, y0]) => y0 > y + 0.6), 'a roof').toBe(true);
    expect(over.some(([, y0, , , top]) => y0 < y + 0.5 && top > y + 0.1), 'a post').toBe(false);
  }
});
