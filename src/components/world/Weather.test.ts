// The weather, for whoever is under the ground or in a room: they neither see the rain nor hear it.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIRS } from '@/game/data/airs';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { LOTS } from '@/game/realm/plan';
import { useGameStore } from '@/game/store/gameStore';
import { audio } from '@/lib/audio';
import { browserToPaintIn } from '@/testing/pen';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin } from '@/testing/session';
import Weather from './Weather';

let mounted: Mounted;
const loops: Record<string, number> = {}, played: [string, number | undefined][] = [];
beforeEach(async () => {
  browserToPaintIn([]);
  vi.spyOn(Math, 'random').mockReturnValue(0.5); // (or a shower ends, once in a long while, before there has been a bolt)
  begin({ destination: 'jewel-deeps', paused: false });
  played.length = 0;
  vi.spyOn(audio, 'setLoop').mockImplementation(((name: string, volume: number) => { loops[name] = volume; }) as never);
  vi.spyOn(audio, 'play').mockImplementation(((name: string, volume?: number) => { played.push([name, volume]); return null; }) as never);
  mounted = await mountScene(createElement(Weather));
  Object.assign(worldEnv, { raining: true, rain: 1, dayCount: 1, under: 0 });
});
afterEach(async () => {
  await mounted.unmount();
  Object.assign(worldEnv, { raining: false, rain: 0, under: 0, flash: 0 });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  begin();
});

/** how it rains for whoever is so far under the ground */
async function rainAt(under: number) {
  worldEnv.under = under;
  await mounted.frames(1);
  const drops = mounted.scene.children.find((o) => o instanceof THREE.Points) as THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  return { seen: drops.visible ? drops.material.opacity : 0, heard: loops.rain };
}

it('is as it is anywhere in the open, half of it at the mouth of a mine, and none of it further in', async () => {
  const open = await rainAt(0), mouth = await rainAt(0.5), deep = await rainAt(1);
  expect(open.seen).toBeGreaterThan(0.5);
  expect(open.heard).toBeGreaterThan(0.4);
  expect(mouth).toEqual({ seen: expect.closeTo(open.seen / 2, 6), heard: expect.closeTo(open.heard / 2, 6) });
  expect(deep).toEqual({ seen: 0, heard: 0 });
  expect(await rainAt(0)).toEqual(open);
});

it('is dry in the room of a building at home', async () => {
  await mounted.change(() => begin({ destination: null, interior: 'keep', paused: false }));
  expect(await rainAt(0)).toEqual({ seen: 0, heard: 0 });
});

it('thunders from far off down there', async () => {
  const thunder = async (under: number) => {
    played.length = 0;
    worldEnv.under = under;
    await mounted.frames(30, 1); // (longer than there ever is between one bolt and the next)
    return played.find(([name]) => name === 'lightning')?.[1];
  };
  const above = await thunder(0), below = await thunder(1);
  expect(above).toBeGreaterThan(0.8);
  expect(below).toBeGreaterThan(0);
  expect(below).toBeLessThan(0.2);
});

/** the player goes from place to place without a break */
const goTo = (destination: string | null, x: number, z: number) => mounted.change(() => { useGameStore.setState({ destination }); Object.assign(playerState, { x, z }); });

it('goes on over every edge of a place, and is left behind only at a door', async () => {
  await goTo(null, 0, 0);
  expect(worldEnv.rain).toBe(1);
  await goTo('template-01', LOTS['template-01'].x, LOTS['template-01'].z);
  expect([worldEnv.raining, worldEnv.rain]).toEqual([true, 1]);
  await goTo('challenge-1', 0, 0);
  expect([worldEnv.raining, worldEnv.rain]).toEqual([false, 0]);
});

it('is always snow at the Frozen Pass, and a little of it falls there all the time', async () => {
  Object.assign(worldEnv, { raining: false, rain: 0 });
  await goTo('template-07', LOTS['template-07'].x, LOTS['template-07'].z);
  await mounted.frames(20, 1);
  expect(worldEnv.raining).toBe(false);
  expect(worldEnv.rain).toBeCloseTo(AIRS['template-07'].falls, 1);
  const { seen, heard } = await rainAt(0);
  expect([seen > 0.25, heard]).toEqual([true, 0]);
  await goTo(null, 0, 0);
  await mounted.frames(20, 1);
  expect((await rainAt(0)).seen).toBe(0);
});

it('drizzles all the time under Cedric’s storm, which is no rain to anybody’s plans, and leaves the lightning to that', async () => {
  Object.assign(worldEnv, { raining: false, rain: 0 });
  await goTo('template-05', LOTS['template-05'].x, LOTS['template-05'].z);
  await mounted.frames(20, 1);
  const { seen, heard } = await rainAt(0);
  expect([worldEnv.rain, seen > 0.1, heard > 0.08]).toEqual([0, true, true]);
  Object.assign(worldEnv, { raining: true, rain: 1 });
  played.length = 0;
  await mounted.frames(30, 1);
  expect(played.filter(([name]) => name === 'lightning')).toEqual([]);
});
