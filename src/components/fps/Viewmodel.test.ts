import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { combatState } from '@/game/combat';
import { playerState } from '@/game/playerState';
import { ridingState } from '@/game/riding';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, ItemId } from '@/game/types';
import { meshesOf } from '@/lib/meshesOf';
import { bareRig } from '@/testing/figure';
import { mountScene, type Mounted } from '@/testing/scene';
import { covers } from '../world/silhouettes';
import Viewmodel from './Viewmodel';

vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);
vi.mock('@/lib/minifigRig', async (original) => ({
  ...(await original<object>()),
  // (its arms are drawn, each as one piece)
  assembleRiggedMinifig: async () => {
    const rig = bareRig();
    for (const arm of ['leftarm', 'rightarm'] as const) rig.joints[arm].add(Object.assign(new THREE.Mesh(), { name: arm }));
    return rig;
  },
}));

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const has = (...items: ItemId[]) => useGameStore.setState({ inventory: Object.fromEntries(items.map((item) => [item, 1])) });
let world: Mounted;

beforeEach(async () => {
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ cameraMode: 'fps', photoMode: false, targetKind: null } as never);
  has('sword', 'shield');
  Object.assign(combatState, { weapon: 'melee', meleeWeapon: 'sword' });
  Object.assign(playerState, { speed: 0, grounded: true, acting: false });
  ridingState.active = false;
  world = await mountScene(createElement(Viewmodel));
  world.camera.position.set(12, 1.6, -30);
  world.camera.rotation.set(-0.2, 2, 0, 'YXZ');
  await world.frames(60);
});
afterEach(async () => {
  await world.unmount();
  useGameStore.setState({ photoMode: false, cameraMode: 'fps' });
  ridingState.active = false;
});

const grip = (hand: 'left' | 'right') => world.scene.getObjectByName(`grip_${hand}`)!;
/** where a hand is on the screen: -1 to 1 across, and up */
const onScreen = (hand: 'left' | 'right') => {
  world.camera.updateMatrixWorld();
  world.scene.updateMatrixWorld();
  return grip(hand).getWorldPosition(new THREE.Vector3()).project(world.camera);
};
/** how wide and high the view is */
const look = async (fov: number, aspect = 16 / 9) => {
  Object.assign(world.camera, { fov, aspect });
  world.camera.updateProjectionMatrix();
  await world.frames(1);
};

describe("the player's own hands", () => {
  it('are before the eyes wherever these are and look, the right one on the right, and hold what the player has', async () => {
    const [left, right] = [onScreen('left'), onScreen('right')];
    expect([right.x > 0.2, right.x < 1, left.x < -0.2, left.x > -1]).toEqual([true, true, true, true]);
    for (const { y, z } of [left, right]) expect([y < -0.4, y > -1.1, z < 1]).toEqual([true, true, true]);
    expect(meshesOf(grip('right')).map((mesh) => mesh.name)).toEqual(['sword']);
    expect(meshesOf(grip('left')).map((mesh) => mesh.name)).toEqual(['lionshield']);
    world.camera.position.set(-400, 20, 7);
    world.camera.rotation.set(0.7, -1, 0, 'YXZ');
    await world.frames(1);
    expect(onScreen('right').distanceTo(right)).toBeLessThan(1e-3);
    has('crossbow', 'bolt');
    combatState.weapon = 'ranged';
    await world.frames(2);
    expect([meshesOf(grip('right')).map((mesh) => mesh.name).sort(), grip('left').children]).toEqual([['bolt', 'crossbow'], []]);
  });

  it('are over whatever shines behind them, as long as they are there', async () => {
    const [{ current }] = covers;
    expect(current!.getObjectByName('grip_right')).toBe(grip('right'));
    await world.change(() => { useGameStore.setState({ cameraMode: 'third' }); });
    await world.frames(1);
    expect([covers.size, current!.visible]).toEqual([1, false]);
  });

  it('look the same in every field of view, while taking aim and in the widest', async () => {
    await look(75);
    const at = onScreen('right');
    for (const fov of [37, 46.5, 60, 90, 100, 107]) {
      await look(fov);
      expect(onScreen('right').setZ(0).distanceTo(at.clone().setZ(0)), `${fov}`).toBeLessThan(1e-6);
    }
    // and in a window as high as it is wide they come together, or they would be out of it
    await look(75, 1);
    expect(Math.abs(onScreen('right').x)).toBeLessThan(1);
    await look(75, 3);
    expect(onScreen('right').y).toBeCloseTo(at.y, 6);
  });

  it('and what is in them are drawn over the wall the player stands at, and cast no shadow', () => {
    const calls: number[][] = [];
    const gl = { getContext: () => ({ depthRange: (from: number, to: number) => calls.push([from, to]) }) } as unknown as THREE.WebGLRenderer;
    const seen = meshesOf(world.scene);
    expect(seen.map((mesh) => mesh.name).sort()).toEqual(['leftarm', 'lionshield', 'rightarm', 'sword']);
    for (const mesh of seen) {
      const drawn = (how: 'onBeforeRender' | 'onAfterRender') => mesh[how](gl, world.scene, world.camera, mesh.geometry, mesh.material as THREE.Material, null as never);
      calls.length = 0;
      drawn('onBeforeRender');
      drawn('onAfterRender');
      // the nearest tenth of the depth there is, and then all of it again for the rest of the world
      expect([mesh.name, mesh.castShadow, calls]).toEqual([mesh.name, false, [[0, 0.1], [0, 1]]]);
    }
  });

  it('are not there in a photo, nor in third person: but in the saddle one always sees with one’s own eyes', async () => {
    const shown = async () => { await world.frames(1); return world.scene.children[0].visible; };
    const seen = [await shown()];
    useGameStore.setState({ photoMode: true });
    seen.push(await shown());
    useGameStore.setState({ photoMode: false, cameraMode: 'third' });
    seen.push(await shown());
    ridingState.active = true;
    seen.push(await shown());
    expect(seen).toEqual([true, false, false, true]);
  });

  it('stand still while the game is paused, and in the air', async () => {
    const travel = async () => {
      const at = [onScreen('right').y];
      for (let i = 0; i < 40; i++) { await world.frames(1); at.push(onScreen('right').y); }
      return Math.max(...at) - Math.min(...at);
    };
    playerState.speed = 7;
    expect(await travel()).toBeGreaterThan(0.01);
    useGameStore.setState({ paused: true });
    expect(await travel()).toBeLessThan(1e-9);
    useGameStore.setState({ paused: false });
    playerState.grounded = false;
    await world.frames(60);
    expect(await travel()).toBeLessThan(1e-3);
  });
});
