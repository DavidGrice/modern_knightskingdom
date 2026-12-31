// What goes off, as it is seen: light at once where it is, and fire and smoke where there is powder in it.
import { createElement as h, type ReactNode } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FLASH_LIGHTS } from '@/game/data/lights';
import { flash, type FlashKind } from '@/game/flashes';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import { gameClock } from '@/game/clock';
import { isFlame } from '@/lib/flames';
import { meshesOf } from '@/lib/meshesOf';
import { mountScene, type Mounted } from '@/testing/scene';
import Flashes from './Flashes';

vi.mock('@react-three/drei', () => { const strip = new THREE.Texture(); return { useTexture: () => strip }; });
vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./Shine', () => ({ default: ({ children, ...userData }: { children?: ReactNode }) => h('object3D', { name: 'shine', userData }, children) }));

let world: Mounted;
beforeEach(async () => {
  runSessionResetHooks();
  useGameStore.setState({ destination: null, paused: false });
  world = await mountScene(h(Flashes));
});
afterEach(async () => { await world.unmount(); runSessionResetHooks(); useGameStore.setState({ destination: null }); });

/** what is seen of a kind: where, how bright, how much fire, and how much smoke */
async function seen(kind: FlashKind) {
  await world.frames(2); // (the smoke is told a frame later)
  return world.scene.getObjectsByProperty('name', `flash: ${kind}`).map((group) => {
    const shine = group.getObjectByName('shine')!, shown = meshesOf(group).filter(({ visible }) => visible);
    expect(shine.userData.light).toBe(FLASH_LIGHTS[kind]);
    return { at: group.position.toArray(), light: shine.userData.share() as number, fire: shown.filter(({ material }) => isFlame(material)).length, smoke: shown.filter(({ material }) => !isFlame(material)).length };
  }).filter(({ light, fire, smoke }) => light || fire || smoke);
}

it('a charge is a flash, then fire, then smoke, and then nothing', async () => {
  expect(await seen('charge')).toEqual([]);
  flash('charge', { x: 5, y: 1, z: -2 }, null);
  expect(await seen('charge')).toEqual([{ at: [5, 1, -2], light: 1, fire: 1, smoke: 1 }]);
  gameClock.advance(0.9);
  expect(await seen('charge')).toEqual([{ at: [5, 1, -2], light: 0, fire: 1, smoke: 1 }]);
  gameClock.advance(1);
  expect(await seen('charge')).toMatchObject([{ light: 0, fire: 0, smoke: 1 }]);
  gameClock.advance(3);
  expect(await seen('charge')).toEqual([]);
});

it('a cannon has fire at its mouth and leaves no smoke, a spell is light alone, and neither is seen in another world', async () => {
  flash('muzzle', { x: 0, y: 1, z: 0 }, null);
  gameClock.advance(1);
  flash('spell', { x: 1, y: 1, z: 0 }, null);
  expect([await seen('muzzle'), await seen('spell')]).toEqual([[], [{ at: [1, 1, 0], light: 1, fire: 0, smoke: 0 }]]);
  gameClock.advance(1);
  flash('muzzle', { x: 2, y: 1, z: 0 }, 'template-01');
  expect(await seen('muzzle')).toEqual([]);
  useGameStore.setState({ destination: 'template-01' });
  expect(await seen('muzzle')).toEqual([{ at: [2, 1, 0], light: 1, fire: 1, smoke: 0 }]);
});
