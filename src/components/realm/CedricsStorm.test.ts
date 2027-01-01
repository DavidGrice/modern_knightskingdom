// The cloud over Cedric's castle and its bolts, as they are drawn.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { lastBolt, STORM } from '@/game/storm';
import { storm } from '@/game/stormNow';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin } from '@/testing/session';
import CedricsStorm, { billows, layBolt, ribbonOf } from './CedricsStorm';

let mounted: Mounted | null = null;
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  vi.restoreAllMocks();
  Object.assign(worldEnv, { under: 0, flash: 0 });
  Object.assign(playerState, { x: 0, z: 0 });
  begin();
});
async function look() {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  begin({ destination: null, paused: false });
  mounted = await mountScene(createElement(CedricsStorm));
  await mounted.frames(1);
  const [cloud, line] = mounted.scene.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  return { cloud, line, uniforms: cloud.material.uniforms };
}

describe('the cloud', () => {
  it('stands over his castle, high over the mountains, its faces to the outside', async () => {
    const { cloud } = await look(), at = cloud.geometry.getAttribute('position'), index = cloud.geometry.index!;
    expect([cloud.position.x, cloud.position.z]).toEqual([STORM.x, STORM.z]);
    const heights = Array.from({ length: at.count }, (_, i) => at.getY(i));
    expect([Math.min(...heights), Math.max(...heights)]).toEqual([expect.closeTo(STORM.base, 3), expect.closeTo(STORM.top, 3)]);
    // (only one side of it is drawn: that has to be the one that one sees)
    const middle = new THREE.Vector3(0, (STORM.base + STORM.top) / 2, 0), corner = (i: number) => new THREE.Vector3().fromBufferAttribute(at, index.getX(i));
    let outside = 0, all = 0;
    for (let t = 0; t < index.count; t += 3) {
      const face = new THREE.Triangle(corner(t), corner(t + 1), corner(t + 2));
      if (face.getArea() < 1) continue;
      all++;
      if (face.getNormal(new THREE.Vector3()).dot(face.getMidpoint(new THREE.Vector3()).sub(middle)) > 0) outside++;
    }
    expect(outside / all).toBeGreaterThan(0.95);
    expect(all).toBeLessThan(3500);
  });

  it('is there by day and by night, seen from home, and gone when he is beaten or one is under the ground', async () => {
    const { cloud, uniforms } = await look();
    expect([cloud.visible, uniforms.within.value, uniforms.share.value]).toEqual([true, 0, 1]);
    worldEnv.under = 1;
    await mounted!.frames(1);
    expect(cloud.visible).toBe(false);
    worldEnv.under = 0;
    await mounted!.change(() => useGameStore.setState({ defeatedCedric: true }));
    await mounted!.frames(700, 0.05);
    expect([storm.stands, cloud.visible]).toEqual([0, false]);
  });

  it('glows where a bolt is, and shows it as a line', async () => {
    const { line, uniforms } = await look();
    let seen = 0;
    for (let i = 0; i < 2000 && seen < 3; i++) {
      await mounted!.frames(1, 0.05);
      const bolt = lastBolt();
      if (!bolt || bolt.since > 0.1) { continue; }
      seen++;
      expect(uniforms.glow.value).toBeGreaterThan(0);
      expect([uniforms.struck.value.x, uniforms.struck.value.z]).toEqual([bolt.x, bolt.z]);
      if (bolt.strength > 0.5) expect(line.visible).toBe(true);
    }
    expect(seen).toBe(3);
  });
});

it('a bolt goes from the cloud to where it strikes, in one piece', () => {
  const ribbon = ribbonOf(), bolt = { x: 100, y: 12, z: -40, nth: 7 };
  layBolt(ribbon, bolt, new THREE.Vector3(0, 2, 0));
  const at = ribbon.getAttribute('position'), all = Array.from({ length: at.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, i));
  expect(all.every((p) => p.toArray().every(Number.isFinite))).toBe(true);
  const low = all.reduce((a, b) => (b.y < a.y ? b : a)), high = all.reduce((a, b) => (b.y > a.y ? b : a));
  expect([low.x, low.y, low.z]).toEqual([expect.closeTo(100, 0), expect.closeTo(12, 3), expect.closeTo(-40, 0)]);
  expect(high.y).toBeGreaterThan(STORM.base);
  for (const p of all) expect(Math.hypot(p.x - 100, p.z + 40)).toBeLessThan(90);
});

it('its billows are as light as they are dark, and go over into themselves at every edge', () => {
  const { data, width } = billows().image as unknown as { data: Uint8Array; width: number };
  const mean = data.reduce((sum, v) => sum + v, 0) / data.length;
  expect(mean).toBeGreaterThan(95);
  expect(mean).toBeLessThan(160);
  for (let i = 0; i < width; i++) {
    expect(Math.abs(data[i * width] - data[i * width + width - 1])).toBeLessThan(45);
    expect(Math.abs(data[i] - data[(width - 1) * width + i])).toBeLessThan(45);
  }
});
