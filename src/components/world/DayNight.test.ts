import { createElement, Fragment } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameClock } from '@/game/clock';
import { daylight, HAZE, hazeReach, ROOFED, worldEnv, type Light, type RGB } from '@/game/env';
import { GRAPHICS_PROFILES } from '@/game/graphicsProfiles';
import { playerState } from '@/game/playerState';
import { AIRS } from '@/game/data/airs';
import { hasSkyOver } from '@/game/data/skies';
import { LOTS } from '@/game/realm/plan';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { mountScene } from '@/testing/scene';
import DayNight from './DayNight';
import { GameSky } from './Sky';

const calm = { time: 0.5, running: false, rain: 0, mist: 0, flash: 0, nightVisionUntil: 0, under: 0 };
beforeEach(() => {
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => new THREE.Texture());
  Object.assign(worldEnv, calm);
  useGameStore.setState({ destination: null, interior: null, paused: false });
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
  useAppStore.setState({ settings: { ...useAppStore.getState().settings, viewDistance: 1 } });
});
afterEach(() => {
  vi.restoreAllMocks();
  Object.assign(worldEnv, calm, { running: true });
  useGameStore.setState({ destination: null, interior: null });
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
});

const fogOf = (scene: THREE.Scene) => scene.fog as THREE.Fog;

/** the light there is in the scene, as env.ts writes it: the lamp's, where that stands from what it lights, and the air's */
function lightIn(scene: THREE.Scene): Light {
  const lamps = scene.children.filter((o) => (o as THREE.Light).isLight);
  expect(lamps.map(({ type }) => type).sort()).toEqual(['DirectionalLight', 'HemisphereLight']);
  const lamp = lamps.find((o) => o instanceof THREE.DirectionalLight)!, air = lamps.find((o) => o instanceof THREE.HemisphereLight)!;
  scene.updateMatrixWorld();
  const [stands, lit] = [lamp, lamp.target].map((o) => o.getWorldPosition(new THREE.Vector3()));
  const [x, y, z] = stands.sub(lit).normalize().toArray();
  return { lamp: lamp.color.toArray() as RGB, from: [x, y, z], air: air.color.toArray() as RGB };
}
const about = ({ lamp, from, air }: Light) => {
  const near = (n: readonly number[], places: number) => n.map((v) => expect.closeTo(v, places));
  return { lamp: near(lamp, 6), from: near(from, 6), air: near(air, 6) };
};

describe('the light', () => {
  const HOURS = [0, 0.27, 0.42, 0.73];
  /** what light there is, hour by hour, for a player at (x, z) */
  async function hours(place: { destination: string | null; interior?: unknown }, x: number, z: number): Promise<Light[]> {
    useGameStore.setState({ interior: null, ...place } as never);
    Object.assign(playerState, { x, z });
    const { scene, frames, unmount } = await mountScene(createElement(DayNight)), seen: Light[] = [];
    for (const time of HOURS) {
      worldEnv.time = time;
      await frames(1);
      seen.push(lightIn(scene));
    }
    await unmount();
    return seen;
  }

  it('is the same under a fair sky anywhere, from the same side: at home, by the river, at a challenge ground, in the arena', async () => {
    const sky = HOURS.map((time) => { worldEnv.time = time; return about(daylight()); });
    for (const [destination, x, z] of [[null, 0, 0], ['template-03', 1654, 960], ['challenge-6', -950, -4270], ['arena', -4200, 4200]] as const) {
      expect(await hours({ destination }, x, z), String(destination)).toEqual(sky);
    }
  });

  it('is the same at any hour where there is a roof', async () => {
    const [room, crypt] = [ROOFED.room, ROOFED.crypt].map(({ lamp, from, air }) => {
      const long = Math.hypot(...from);
      return HOURS.map(() => about({ lamp, from: [from[0] / long, from[1] / long, from[2] / long], air }));
    });
    expect(await hours({ destination: null, interior: { buildingId: 'b1', type: 'keep' } }, 85, 85)).toEqual(room);
    expect(await hours({ destination: 'dungeon' }, 4200, 4200)).toEqual(crypt);
  });

  it('falls beside the player with shadows, wherever he goes, and does not tremble at each of his steps', async () => {
    const { shadowFrustumHalf: half } = GRAPHICS_PROFILES[useAppStore.getState().settings.graphicsQuality];
    const { scene, frames, unmount } = await mountScene(createElement(DayNight));
    const lamp = scene.children.find((o) => o instanceof THREE.DirectionalLight)!;
    const seen = new Set<string>();
    for (let step = 0; step < 100; step++) {
      Object.assign(playerState, { x: step * 0.5, z: -step * 0.2 });
      await frames(1);
      const { x, z } = lamp.target.position;
      expect(Math.max(Math.abs(x - playerState.x), Math.abs(z - playerState.z))).toBeLessThan(half / 4);
      seen.add(`${x} ${z}`);
    }
    expect(seen.size).toBeLessThan(10);
    await unmount();
  });

  it('has the shadows as sharp, and as far about, as the level of quality says', async () => {
    const { settings } = useAppStore.getState();
    const { scene, change, unmount } = await mountScene(createElement(DayNight));
    const { shadow } = scene.children.find((o) => o instanceof THREE.DirectionalLight)!;
    for (const graphicsQuality of ['performance', 'balanced', 'ultra'] as const) {
      await change(() => useAppStore.setState({ settings: { ...settings, graphicsQuality } }));
      const { shadowMapSize, shadowFrustumHalf } = GRAPHICS_PROFILES[graphicsQuality], { left, right, top, bottom } = shadow.camera;
      expect([shadow.mapSize.x, right, left, top, bottom], graphicsQuality).toEqual([shadowMapSize, shadowFrustumHalf, -shadowFrustumHalf, shadowFrustumHalf, -shadowFrustumHalf]);
      expect(shadow.normalBias).toBeCloseTo(2.5 * 2 * shadowFrustumHalf / shadowMapSize, 6);
    }
    useAppStore.setState({ settings });
    await unmount();
  });

  it('is enough to see by at midnight for whoever has drunk the brew', async () => {
    const { scene, frames, unmount } = await mountScene(createElement(DayNight));
    worldEnv.time = 0;
    await frames(1);
    const { air } = lightIn(scene);
    worldEnv.nightVisionUntil = gameClock.now() + 1000;
    await frames(1);
    expect(lightIn(scene).air).toEqual(air.map((v) => expect.closeTo(v + 1, 6)));
    await unmount();
  });
});

describe('under the ground', () => {
  it('there is no sky: it is dark behind everything, and what is far off goes into the dark', async () => {
    const { scene, frames, change, unmount } = await mountScene(createElement(DayNight));
    await frames(1);
    expect(scene.background).toBeNull();
    await change(() => useGameStore.setState({ destination: 'dungeon' }));
    await frames(1);
    expect(hasSkyOver('dungeon')).toBe(false);
    const { r, g, b } = scene.background as THREE.Color;
    expect(Math.max(r, g, b)).toBeLessThan(0.02);
    expect(fogOf(scene).color.toArray()).toEqual([r, g, b]);
    expect([fogOf(scene).near, fogOf(scene).far]).toEqual([HAZE.crypt.near, HAZE.crypt.far]);
    await change(() => useGameStore.setState({ destination: null }));
    await frames(1);
    expect(scene.background).toBeNull();
    expect(fogOf(scene).far).toBe(HAZE.clear.far);
    await unmount();
  });
});

describe('in a place that has both the open and what lies under it', () => {
  it('the light and the haze of the day give way to the dark as far as one is under the ground, and come back', async () => {
    const { scene, frames, unmount } = await mountScene(createElement(DayNight)), dark = new THREE.Color();
    const at = async (under: number) => {
      worldEnv.under = under;
      await frames(1);
      const { lamp, air } = lightIn(scene), { color, near, far } = fogOf(scene);
      return { lamp, air, haze: color.toArray(), near, far };
    };
    const [open, half, deep, again] = [await at(0), await at(0.5), await at(1), await at(0)];
    expect(again).toEqual(open);
    expect(deep.lamp).toEqual(ROOFED.crypt.lamp.map((v) => expect.closeTo(v, 6)));
    expect(deep.air).toEqual(ROOFED.crypt.air.map((v) => expect.closeTo(v, 6)));
    expect([deep.near, deep.far]).toEqual([HAZE.crypt.near, HAZE.crypt.far]);
    expect(Math.max(...dark.fromArray(deep.haze).toArray())).toBeLessThan(0.02);
    for (const what of ['near', 'far'] as const) expect(half[what]).toBeCloseTo((open[what] + deep[what]) / 2, 6);
    half.air.forEach((v, i) => expect(v).toBeCloseTo((open.air[i] + deep.air[i]) / 2, 6));
    // where there is no sky at all it is as dark, whatever anybody says of it
    useGameStore.setState({ destination: 'dungeon' });
    await frames(1);
    expect(fogOf(scene).far).toBe(HAZE.crypt.far);
    await unmount();
  });
});

describe('what is heard of the land round one', () => {
  it('is nothing under the ground, and is there again outside', async () => {
    useGameStore.setState({ destination: 'jewel-deeps' });
    const { frames, unmount } = await mountScene(createElement(DayNight));
    const at = async (under: number) => { worldEnv.under = under; await frames(1); return audio.ambienceBiome; };
    expect([await at(0), await at(0.4), await at(1), await at(0)]).toEqual(['meadow', 'meadow', 'silent', 'meadow']);
    await unmount();
  });
});

describe('the haze', () => {
  it('has the colour of the sky at the horizon, at any hour and in any weather: what is far off goes into the sky', async () => {
    for (const destination of [null, 'template-05', 'template-07'] as const) {
      useGameStore.setState({ destination });
      Object.assign(playerState, destination ? { x: LOTS[destination].x, z: LOTS[destination].z } : { x: 0, z: 0 });
      const { scene, frames, unmount } = await mountScene(createElement(Fragment, {}, createElement(DayNight), createElement(GameSky)));
      await frames(2);
      const box = scene.children.find((o) => (o as THREE.Mesh).isMesh && o.visible) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial[]>;
      const shader = { ...THREE.ShaderLib.basic, uniforms: {} as Record<string, THREE.IUniform> };
      box.material[0].onBeforeCompile(shader as never, null as never);
      for (const air of [{ time: 0.5 }, { time: 0.02 }, { time: 0.27 }, { time: 0.73 }, { rain: 1 }, { rain: 0.4, time: 0.76 }, { mist: 1 }]) {
        Object.assign(worldEnv, calm, air);
        await frames(1);
        expect(fogOf(scene).color.toArray(), `${destination} ${JSON.stringify(air)}`).toEqual(shader.uniforms.haze.value.toArray());
      }
      await unmount();
    }
    expect([hasSkyOver(null), hasSkyOver('template-07'), hasSkyOver('dungeon')]).toEqual([true, true, false]);
  });

  it('and the light are those of the place: gloom about the Rival Castle, and one sees less far there', async () => {
    const at = async (destination: 'template-05' | null) => {
      useGameStore.setState({ destination });
      Object.assign(playerState, destination ? { x: LOTS[destination].x, z: LOTS[destination].z } : { x: 0, z: 0 });
      const { scene, frames, unmount } = await mountScene(createElement(DayNight));
      await frames(1);
      const seen = { lamp: lightIn(scene).lamp, far: fogOf(scene).far };
      await unmount();
      return seen;
    };
    const home = await at(null), there = await at('template-05'), { lamp, reach } = AIRS['template-05'];
    expect(there.lamp).toEqual(home.lamp.map((v, i) => expect.closeTo(v * lamp[i], 6)));
    expect(there.far).toBeCloseTo(home.far * reach, 6);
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
