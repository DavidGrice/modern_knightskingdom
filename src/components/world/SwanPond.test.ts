// The pond and the paddock as they stand: the swans go round on the water, looking where they swim; the horses stand within the fence.
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import type { Object3D } from 'three';
import { sizeFor } from '@/game/data/buildables';
import { useGameStore } from '@/game/store/gameStore';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import SwanPond, { swumBy } from './SwanPond';
import Paddock from './Paddock';

let mounted: Mounted;
afterEach(async () => {
  await mounted.unmount();
  useGameStore.setState({ paused: false });
});
const all = (name: string): Object3D[] => { const found: Object3D[] = []; mounted.scene.traverse((o) => { if (o.name === name) found.push(o); }); return found; };

it('three swans swim round the pond, each the way it looks, and rest while the game does', async () => {
  mounted = await mountScene(createElement(SwanPond, { id: 'p1' }));
  await mounted.frames(1);
  const swans = all('swan'), [wide, deep] = sizeFor('swan_pond', 0);
  expect(swans).toHaveLength(3);
  for (let i = 0; i < 40; i++) {
    const from = swans.map((s) => s.position.clone());
    await mounted.frames(20);
    swans.forEach((s, nth) => {
      const { min, max } = boxOf(s), way = s.position.clone().sub(from[nth]);
      expect(Math.max(-min.x, max.x)).toBeLessThan(wide / 2);
      expect(Math.max(-min.z, max.z)).toBeLessThan(deep / 2);
      if (way.length() > 0.005) expect(Math.sin(s.rotation.y) * way.x + Math.cos(s.rotation.y) * way.z).toBeGreaterThan(0.8 * way.length());
    });
  }
  useGameStore.setState({ paused: true });
  const [{ position }] = swans, still = position.clone();
  await mounted.frames(20);
  expect(position.distanceTo(still)).toBe(0);
});

it('no swan swims into the one before it, or backwards', () => {
  for (let t = 0; t < 300; t++) {
    const at = [0, 1, 2].map((nth) => swumBy(t, nth));
    at.forEach((a, nth) => {
      expect(swumBy(t + 1, nth)).toBeGreaterThanOrEqual(a);
      const gap = (at[(nth + 1) % 3] - a + 4 * Math.PI) % (2 * Math.PI);
      expect(Math.min(gap, 2 * Math.PI - gap)).toBeGreaterThan(0.8);
    });
  }
});

it('two horses stand in the paddock, clear of its fence and of each other', async () => {
  mounted = await mountScene(createElement(Paddock));
  await mounted.frames(2);
  const horses = all('horse'), [wide, deep] = sizeFor('paddock', 0);
  expect(horses).toHaveLength(2);
  const boxes = horses.map(boxOf);
  for (const { min, max } of boxes) {
    expect(Math.max(-min.x, max.x)).toBeLessThan(wide / 2 - 0.2);
    expect(Math.max(-min.z, max.z)).toBeLessThan(deep / 2 - 0.2);
  }
  expect(boxes[0].intersectsBox(boxes[1])).toBe(false);
});
