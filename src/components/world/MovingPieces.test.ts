// What opens and shuts of the placed pieces, and the quintain that goes round.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { labAssetId } from '@/game/data/buildables';
import { quintainSpins } from '@/game/quintain';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { groupOfKind, movingPartsOf } from '@/lib/movingParts';
import { mountScene, type Mounted } from '@/testing/scene';
import { Gate, Opening, Quintain } from './MovingPieces';

let mounted: Mounted;
const opening = (type: string): PlacedBuilding => ({ id: 'b901', type, x: 0, z: 0, rot: 0, built: 1 });
const shut = (yes: boolean) => useGameStore.setState({ gateOpen: { b901: !yes } });
/** how high in the world that is which goes up */
const height = (thing: THREE.Object3D) => { thing.updateWorldMatrix(true, false); return thing.getWorldPosition(new THREE.Vector3()).y; };
const bars = () => groupOfKind(mounted.scene.getObjectByName('gate')!, 'portcullis');
const portcullis = () => height(bars());

beforeEach(() => useGameStore.setState({ gateOpen: {}, paused: false }));
afterEach(async () => {
  await mounted.unmount();
  for (const id of Object.keys(quintainSpins)) delete quintainSpins[id];
});

describe("a castle's gate", () => {
  /** how high its portcullis hangs over the ground when it is shut, told from its middle */
  async function whenShut() {
    shut(true);
    mounted = await mountScene(createElement(Opening, opening('gate')));
    const at = portcullis();
    await mounted.unmount();
    return at;
  }

  it('is open until somebody shuts it, and is there at once as it was left', async () => {
    const low = await whenShut();
    useGameStore.setState({ gateOpen: {} });
    mounted = await mountScene(createElement(Opening, opening('gate')));
    expect(portcullis() - low).toBeCloseTo(3.04, 5); // nineteen plates: a rider goes under it
    await mounted.frames(5);
    expect(portcullis() - low).toBeCloseTo(3.04, 5);
    expect(portcullis()).toBeGreaterThan(low); // (its model is upside down: up is up all the same)
  });

  it('is hauled up slowly, and let down at a run', async () => {
    const low = await whenShut();
    mounted = await mountScene(createElement(Opening, opening('gate')));
    await mounted.change(() => shut(false));
    expect(portcullis()).toBeCloseTo(low, 9); // (not at once)
    await mounted.frames(10, 0.05);
    expect(portcullis() - low).toBeCloseTo(1, 5); // two metres a second
    await mounted.frames(40, 0.05);
    expect(portcullis() - low).toBeCloseTo(3.04, 5); // and no higher
    await mounted.change(() => shut(true));
    await mounted.frames(4, 0.05);
    expect(portcullis() - low).toBeCloseTo(2.04, 5); // five metres a second
    await mounted.frames(20, 0.05);
    expect(portcullis()).toBeCloseTo(low, 5);
  });

  it('stands still but for its portcullis, and leaves every other gate as it is', async () => {
    shut(true);
    mounted = await mountScene([createElement(Opening, { ...opening('gate'), key: 1 }), createElement(Gate, { type: 'gatehouse', open: false, key: 2 })]);
    const frame = groupOfKind(mounted.scene.getObjectByName('gate')!, 'gate'), other = groupOfKind(mounted.scene.getObjectByName('gatehouse')!, 'portcullis');
    const [of, theirs] = [height(frame), height(other)];
    await mounted.change(() => shut(false));
    await mounted.frames(20, 0.05);
    expect([height(frame), height(other)]).toEqual([of, theirs]);
    expect(portcullis()).toBeGreaterThan(theirs + 1.9);
    expect(bars().parent).toBe(frame);
  });

  it('does not move while the game is paused', async () => {
    shut(true);
    mounted = await mountScene(createElement(Opening, opening('gate')));
    const low = portcullis();
    await mounted.change(() => { shut(false); useGameStore.setState({ paused: true }); });
    await mounted.frames(10, 0.05);
    expect(portcullis()).toBe(low);
  });
});

describe.each(['door', 'window'])('a %s', (type) => {
  const leaf = () => groupOfKind(mounted.scene.getObjectByName(type)!, 'leaf');
  /** how far its leaf is turned on its hinges, the way that it opens (radians) */
  const opened = () => {
    const [{ axle }] = movingPartsOf(labAssetId(type))!.moves, { x, y, z, w } = leaf().quaternion;
    expect([x, z]).toEqual([0, 0]);
    return 2 * Math.atan2(y * axle![1], w);
  };

  it('swings open on its hinges, a little more than square to its frame, and that stays where it is', async () => {
    shut(true);
    mounted = await mountScene(createElement(Opening, opening(type)));
    const frame = mounted.scene.getObjectByName(type)!, hinges = leaf().position.clone();
    expect(opened()).toBe(0);
    await mounted.change(() => shut(false));
    await mounted.frames(5, 0.05);
    expect(opened()).toBeCloseTo(1, 6); // four radians a second
    await mounted.frames(10, 0.05);
    expect(opened()).toBeCloseTo(100 * Math.PI / 180, 6);
    expect([...frame.position, frame.rotation.y, ...leaf().position]).toEqual([0, 0, 0, 0, ...hinges]);
    await mounted.change(() => shut(true));
    await mounted.frames(10, 0.05);
    expect(opened()).toBe(0);
  });

  it('is there at once as it was left', async () => {
    mounted = await mountScene(createElement(Opening, opening(type)));
    expect(opened()).toBeCloseTo(100 * Math.PI / 180, 6);
  });
});

describe('the quintain', () => {
  const beam = () => groupOfKind(mounted.scene.getObjectByName('quintain')!, 'beam');

  it('has its beam go round by as much as it was struck, while its post stands', async () => {
    mounted = await mountScene(createElement(Quintain, { id: 'b901' }));
    const post = mounted.scene.getObjectByName('quintain')!;
    quintainSpins.b901 = 0.9;
    await mounted.frames(1, 0.05);
    expect(beam().rotation.y).toBeCloseTo(-0.45, 9); // nine a second
    await mounted.frames(3, 0.05);
    expect(beam().rotation.y).toBeCloseTo(-0.9, 9);
    expect(post.rotation.y).toBe(0);
  });

  it('is there at once as it was left, and does not go round once more whenever its world is drawn again', async () => {
    quintainSpins.b901 = 12;
    mounted = await mountScene(createElement(Quintain, { id: 'b901' }));
    expect(beam().rotation.y).toBe(-12);
    await mounted.frames(2);
    expect(beam().rotation.y).toBe(-12);
  });
});
