import { createElement, Fragment } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HAZE, hazeReach, worldEnv } from '@/game/env';
import { SKIES, skyOver, type SkyId } from '@/game/data/skies';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { mountScene } from '@/testing/scene';
import DayNight from './DayNight';
import { GameSky } from './Sky';

const calm = { time: 0.5, running: false, rain: 0, mist: 0, flash: 0 };
beforeEach(() => {
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture());
  Object.assign(worldEnv, calm);
  useGameStore.setState({ destination: null, paused: false });
  useAppStore.setState({ settings: { ...useAppStore.getState().settings, viewDistance: 1 } });
});
afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(worldEnv, calm, { running: true });
  useGameStore.setState({ destination: null });
});

const fogOf = (scene: THREE.Scene) => scene.fog as THREE.Fog;

describe('the haze', () => {
  it('has the colour of the sky at the horizon, at any hour and in any weather: what is far off goes into the sky', async () => {
    for (const destination of [null, 'template-07']) {
      useGameStore.setState({ destination });
      const variant: SkyId = skyOver(destination);
      const { scene, frames, unmount } = await mountScene(createElement(Fragment, {}, createElement(DayNight), createElement(GameSky, { variant })));
      const box = scene.children.find((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial[]>;
      for (const air of [{ time: 0.5 }, { time: 0.02 }, { time: 0.27 }, { time: 0.73 }, { rain: 1 }, { rain: 0.4, time: 0.76 }, { mist: 1 }]) {
        Object.assign(worldEnv, calm, air);
        await frames(1);
        const sky = new THREE.Color(SKIES[variant].horizon).multiply(box.material[0].color);
        expect(fogOf(scene).color.toArray(), `${variant} ${JSON.stringify(air)}`).toEqual(sky.toArray());
      }
      await unmount();
    }
    // (each place its own: the mountains' sky is the darker one)
    expect([skyOver(null), skyOver('template-01'), skyOver('template-07')]).toEqual(['grass', 'grass', 'mountains']);
  });

  it('closes in with the rain, and more so with mist; and never turns inside out, should both be about', () => {
    const at = (rain: number, mist: number) => {
      Object.assign(worldEnv, { rain, mist });
      const { near, far } = hazeReach();
      return [near, far].map((m) => Math.round(m * 1e6) / 1e6);
    };
    const { clear, rain, mist } = HAZE;
    expect([at(0, 0), at(1, 0), at(0, 1)]).toEqual([[clear.near, clear.far], [rain.near, rain.far], [mist.near, mist.far]]);
    expect(at(0.5, 0)).toEqual([(clear.near + rain.near) / 2, (clear.far + rain.far) / 2]);
    for (let r = 0; r <= 1; r += 0.25) {
      for (let m = 0; m <= 1; m += 0.25) {
        const [near, far] = at(r, m);
        expect(near).toBeGreaterThan(0);
        expect(far).toBeGreaterThan(near * 2);
      }
    }
  });

  it('is as far off as the player has set', async () => {
    const { scene, frames, change, unmount } = await mountScene(createElement(DayNight));
    await frames(1);
    expect([fogOf(scene).near, fogOf(scene).far]).toEqual([HAZE.clear.near, HAZE.clear.far]);
    await change(() => useAppStore.setState({ settings: { ...useAppStore.getState().settings, viewDistance: 1.25 } }));
    await frames(1);
    expect([fogOf(scene).near, fogOf(scene).far]).toEqual([HAZE.clear.near * 1.25, HAZE.clear.far * 1.25]);
    await unmount();
  });
});
