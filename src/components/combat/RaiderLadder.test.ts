import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// (`loading`: the models are still on their way)
const H = vi.hoisted(() => ({ loading: false }));
vi.mock('@/game/models', async () => {
  const { use } = await import('react');
  const { models } = await import('@/testing/models');
  const underWay = new Promise<never>(() => {});
  return { ...models, useModels: (urls: readonly string[]) => (H.loading ? use(underWay) : models.useModels(urls)) };
});
vi.mock('@/game/ground', async (original) => ({
  ...(await original<typeof import('@/game/ground')>()), homeGroundY: (x: number, z: number) => 0.5 + 0.01 * x + 0.02 * z,
}));

import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { raiderLadderState } from '@/game/raiderLadder';
import { useGameStore } from '@/game/store/gameStore';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import RaiderLadder from './RaiderLadder';

const STAIR = 'oc6096-5';
let mounted: Mounted;
/** the ladder as it stands in the scene: the group that is moved about */
const ladder = () => mounted.scene.children[0];
const frame = (dt = 1 / 60) => mounted.frames(1, dt);
const placed = (it: Partial<typeof raiderLadderState>) => Object.assign(raiderLadderState, { active: true, ...it });

beforeEach(async () => {
  useGameStore.setState({ paused: false });
  Object.assign(raiderLadderState, { active: false, x: 0, z: 0, hp: 22, wrecked: false, wreckT: 0, planted: false, baseX: 0, baseZ: 0, baseYaw: 0, climbers: [] });
  if (!H.loading) mounted = await mountScene(createElement(RaiderLadder));
});
afterEach(async () => { await mounted.unmount(); });

describe("the raiders' siege ladder", () => {
  it('while its model is loading, holds up nothing else', async () => {
    await mounted.unmount();
    H.loading = true;
    mounted = await mountScene([createElement(RaiderLadder, { key: 'ladder' }), createElement('object3D', { key: 'other', name: 'the homestead' })]);
    expect(mounted.scene.getObjectByName(STAIR)).toBeUndefined();
    expect(mounted.scene.getObjectByName('the homestead')).toBeDefined();
    H.loading = false;
  });

  it('is the Siege Stair that the player can place, as large as theirs, and hidden to begin with', () => {
    expect(BUILDABLE_BY_ID[STAIR].name).toBe('Siege Stair');
    expect(boxOf(mounted.scene.getObjectByName(STAIR)!).getSize(new THREE.Vector3()).toArray()).toEqual(BUILDABLE_BY_ID[STAIR].size.map((s) => expect.closeTo(s, 4)));
    expect(ladder().visible).toBe(false);
  });

  it('stays hidden while there is no ladder in play, and stands where its record says once there is', async () => {
    await frame();
    expect(ladder().visible).toBe(false);
    placed({ planted: true, x: 3, z: 4, baseX: 3, baseZ: 4, baseYaw: 1.2 });
    await frame();
    expect(ladder().visible).toBe(true);
    expect(ladder().position.toArray()).toEqual([3, 0.5 + 0.03 + 0.08, 4]);
    expect(ladder().rotation.toArray().slice(0, 3)).toEqual([0, 1.2, 0]);
    raiderLadderState.active = false;
    await frame();
    expect(ladder().visible).toBe(false);
  });

  it('tips over when wrecked, lies six seconds and is gone', async () => {
    placed({ planted: true, x: 3, z: 4, baseX: 3, baseZ: 4, baseYaw: 1.2, hp: 0, wrecked: true, wreckT: 0 });
    await mounted.frames(9, 0.05); // half of the 0.9 s it takes to tip
    expect(raiderLadderState.wreckT).toBeCloseTo(0.45, 9);
    expect(ladder().visible).toBe(true);
    // half tipped: 0.3 of its 0.6 radians over, sunk half of its 0.15 m, still facing the wall
    const { rotation, position } = ladder();
    expect([rotation.x, rotation.y, rotation.z]).toEqual([0, 1.2, expect.closeTo(0.3, 9)]);
    expect(position.y).toBeCloseTo(0.5 + 0.03 + 0.08 - 0.075, 9);
    raiderLadderState.wreckT = 5.95;
    await frame(0.04); // not six seconds yet: still lying there, fully tipped
    expect([ladder().visible, raiderLadderState.active]).toEqual([true, true]);
    expect(ladder().rotation.z).toBeCloseTo(0.6, 9);
    await frame(0.04);
    expect([ladder().visible, raiderLadderState.active]).toEqual([false, false]);
  });

  it('walks straight for its base and plants itself there; the pause menu holds it still', async () => {
    // five metres off, three east and four south of it
    placed({ planted: false, x: 0, z: 0, baseX: 3, baseZ: 4, baseYaw: 0 });
    useGameStore.setState({ paused: true });
    await frame(0.05);
    expect([raiderLadderState.x, raiderLadderState.z, ladder().visible]).toEqual([0, 0, false]);
    useGameStore.setState({ paused: false });
    await frame(0.05); // 1.1 m/s for a twentieth of a second: 0.055 m, three fifths of it east and four fifths south
    expect(raiderLadderState.x).toBeCloseTo(0.033, 9);
    expect(raiderLadderState.z).toBeCloseTo(0.044, 9);
    expect(raiderLadderState.planted).toBe(false);
    expect([ladder().position.x, ladder().position.z]).toEqual([raiderLadderState.x, raiderLadderState.z]);
    // 0.31 m short of the base it still walks; within 0.3 m it is there
    Object.assign(raiderLadderState, { x: 3, z: 3.69 });
    await frame(0.01);
    expect(raiderLadderState.z).toBeCloseTo(3.701, 9);
    expect(raiderLadderState.planted).toBe(false);
    await frame(0.01);
    expect([raiderLadderState.x, raiderLadderState.z, raiderLadderState.planted]).toEqual([3, 4, true]);
    expect([ladder().position.x, ladder().position.z]).toEqual([3, 4]);
  });

  it('wrecked on its way in, it walks no further', async () => {
    placed({ planted: false, x: 0, z: 0, baseX: 3, baseZ: 4, baseYaw: 0, hp: 0, wrecked: true, wreckT: 0 });
    await mounted.frames(2, 0.05);
    expect([raiderLadderState.x, raiderLadderState.z, raiderLadderState.planted]).toEqual([0, 0, false]);
  });
});
