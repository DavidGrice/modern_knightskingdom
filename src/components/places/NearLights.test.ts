// Many spots that light comes from, and the few lamps that go to the nearest of them.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, expect, it } from 'vitest';
import { mountScene, type Mounted } from '@/testing/scene';
import NearLights, { type Light } from './NearLights';

const ROW: Light[] = Array.from({ length: 12 }, (_, i) => ({ x: i * 6, y: 2, z: 0, colour: i ? '#ff9a3c' : '#0000ff', bright: 10, reach: 14 }));
let mounted: Mounted | null = null;
afterEach(async () => { await mounted?.unmount(); mounted = null; });

/** where it shines, and how bright, for whoever stands at x */
async function shining(x: number): Promise<Map<number, number>> {
  mounted!.camera.position.set(x, 2, 3);
  await mounted!.frames(1);
  const found = new Map<number, number>();
  mounted!.scene.traverse((o) => { if (o instanceof THREE.PointLight && o.intensity > 0) found.set(o.position.x, o.intensity); });
  return found;
}

it('shines at the nearest of them alone, as bright as they are', async () => {
  mounted = await mountScene(createElement(NearLights, { of: ROW, most: 4 }));
  const first = await shining(0);
  expect([...first.keys()].sort((a, b) => a - b)).toEqual([0, 6, 12, 18]);
  expect(first.get(0)).toBe(10);
  expect([...(await shining(60)).keys()].every((x) => x >= 42)).toBe(true);
});

it('has faded where it leaves, and is dark yet where it comes: nobody sees a lamp go', async () => {
  mounted = await mountScene(createElement(NearLights, { of: ROW, most: 4 }));
  let before = await shining(0);
  for (let x = 0.1; x < 60; x += 0.1) {
    const now = await shining(x);
    for (const spot of new Set([...before.keys(), ...now.keys()])) expect(Math.abs((now.get(spot) ?? 0) - (before.get(spot) ?? 0)), `${spot} from ${x}`).toBeLessThan(1);
    before = now;
  }
});

it('shines at all of them where there are no more than it has lamps', async () => {
  mounted = await mountScene(createElement(NearLights, { of: ROW.slice(0, 2), most: 4 }));
  expect(await shining(400)).toEqual(new Map([[0, 10], [6, 10]]));
});
