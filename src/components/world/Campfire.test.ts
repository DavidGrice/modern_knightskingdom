// A campfire as it is drawn: its bricks, and its flames as long as it is lit.
import { createElement } from 'react';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./Crackle', () => ({ default: () => null }));
vi.mock('./LabFlame', async () => {
  const { createElement } = await import('react');
  return { default: ({ height = 0, position, light = true }: { height?: number; position?: [number, number, number]; light?: boolean }) => (
    createElement('object3D', { name: 'flame', position, userData: { height, light } })
  ) };
});

import { layOut } from '@/game/data/builds';
import { CAMPFIRE } from '@/game/data/campBuilds';
import { meshesOf } from '@/lib/meshesOf';
import { boxOf } from '@/testing/measure';
import { mountScene } from '@/testing/scene';
import Campfire from './Campfire';

/** the size of its bricks, and its flames */
async function fire(lit: boolean) {
  const mounted = await mountScene(createElement(Campfire, { lit })), flames: THREE.Object3D[] = [];
  mounted.scene.traverse((o) => { if (o.name === 'flame') flames.push(o); });
  const bricks = meshesOf(mounted.scene), size = bricks.length ? boxOf(mounted.scene).getSize(new THREE.Vector3()).toArray() : null;
  await mounted.unmount();
  return { size, flames };
}

describe('a campfire', () => {
  const stones = layOut(CAMPFIRE).size;

  it('is a ring of stones, with flames in it, and one light to them all', async () => {
    const { size, flames } = await fire(true);
    expect(size).toEqual(stones.map((v) => expect.closeTo(v, 4)));
    expect(flames.length).toBeGreaterThan(1);
    expect(flames.filter(({ userData }) => userData.light)).toHaveLength(1);
    for (const { position: { x, y, z } } of flames) {
      expect(Math.hypot(x, z)).toBeLessThan(stones[0] / 2 - 0.35);
      expect(y).toBeLessThan(stones[1]);
    }
  });

  it('is only its stones when it is out', async () => {
    const { size, flames } = await fire(false);
    expect([size, flames]).toEqual([stones.map((v) => expect.closeTo(v, 4)), []]);
  });
});
