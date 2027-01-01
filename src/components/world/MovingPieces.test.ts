// What opens and shuts of the placed pieces, and the quintain that goes round.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { labAssetId } from '@/game/data/buildables';
import { MODELS } from '@/game/data/dressing';
import { quintainSpins } from '@/game/quintain';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { groupOfKind, movingPartsOf } from '@/lib/movingParts';
import { UNIT } from '@/lib/scale';
import { mountScene, type Mounted } from '@/testing/scene';
import { Gate, Jail, Opening, OpeningProp, Quintain } from './MovingPieces';

/** how far open the door of the jail is to be */
const jail = vi.hoisted(() => ({ door: 0 }));
vi.mock('@/game/prisoners/inmates', () => ({ doorOf: () => jail.door }));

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

describe('the castle of a world', () => {
  const { castleHill: { model: hill }, castleKeep: { model: keep } } = MODELS;
  /** where the end of the drawbridge is, told from its hinges: which way is out, and up (metres) */
  function end(): [out: number, up: number] {
    const bridge = groupOfKind(mounted.scene.getObjectByName(hill)!, 'drawbridge'), { moves: [{ about: [, y] }] } = movingPartsOf('oc6098-1')!;
    bridge.updateWorldMatrix(true, false);
    const at = bridge.localToWorld(new THREE.Vector3(0, -y, -101)).sub(bridge.getWorldPosition(new THREE.Vector3())); // (it lies on the ground)
    expect(at.x).toBeCloseTo(0, 6);
    return [at.z / UNIT, at.y / UNIT];
  }

  it('has its drawbridge down when it stands open, from the gate to the ground, and upright before the gate when it does not', async () => {
    mounted = await mountScene(createElement(OpeningProp, { url: hill, open: true }));
    expect(end()).toEqual([expect.closeTo(101, 3), expect.closeTo(-54.29, 3)]);
    await mounted.unmount();
    mounted = await mountScene(createElement(OpeningProp, { url: hill, open: false }));
    const [out, up] = end();
    expect(Math.abs(out)).toBeLessThan(5);
    expect(up).toBeGreaterThan(114);
  });

  it('has it wound up slowly, and come down faster, over the way in', async () => {
    const Hill = () => createElement(OpeningProp, { url: hill, open: useGameStore(({ gateOpen }) => gateOpen.b901) });
    shut(false);
    mounted = await mountScene(createElement(Hill));
    /** how long it takes, in steps of a tenth of a second, and how far out its end is at the farthest */
    async function goes(to: boolean) {
      await mounted.change(() => shut(!to));
      let steps = 0, last = end(), far = last[0];
      for (;; steps++) {
        await mounted.frames(1, 0.1);
        const now = end();
        if (Math.hypot(now[0] - last[0], now[1] - last[1]) < 1e-6) return { steps, far };
        far = Math.max(far, (last = now)[0]);
      }
    }
    const up = await goes(false), down = await goes(true);
    expect(up.steps).toBeGreaterThan(30);
    expect(down.steps).toBeGreaterThan(15);
    expect(down.steps).toBeLessThan(up.steps);
    for (const { far } of [up, down]) expect(far).toBeGreaterThan(112); // (level, half way)
  });

  it('has the portcullis up in its gate when it stands open', async () => {
    const heights: number[] = [];
    for (const open of [false, true]) {
      mounted = await mountScene(createElement(OpeningProp, { url: keep, open }));
      heights.push(height(groupOfKind(mounted.scene.getObjectByName(keep)!, 'portcullis')));
      if (!open) await mounted.unmount();
    }
    expect((heights[1] - heights[0]) / UNIT).toBeCloseTo(19 * 3.2, 3);
  });
});

describe.each([['door', 100], ['window', 100], ['gen_12_l407100', 0], ['gen_14_l453201', 0], ['gen_16_l453202', 0]] as const)('the piece %s', (type, atFirst) => {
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
    expect(opened()).toBeCloseTo(atFirst * Math.PI / 180, 6);
  });
});

describe.each(['oc6094-2', 'oc6094b5'])('the jail %s', (type) => {
  const door = () => groupOfKind(mounted.scene.getObjectByName(type)!, 'leaf');
  const turned = () => 2 * Math.acos(Math.min(1, Math.abs(door().quaternion.w)));

  it('has its door of bars swing open on its hinges for somebody who is led in, and to behind them', async () => {
    jail.door = 0;
    mounted = await mountScene(createElement(Jail, opening(type)));
    const hinges = door().position.clone();
    await mounted.frames(5, 0.05);
    expect(turned()).toBe(0);
    jail.door = 1;
    await mounted.frames(5, 0.05);
    expect(turned()).toBeCloseTo(0.5, 6); // (two radians a second)
    await mounted.frames(20, 0.05);
    expect([turned(), ...door().position]).toEqual([expect.closeTo(100 * Math.PI / 180, 6), ...hinges]);
    jail.door = 0;
    await mounted.frames(20, 0.05);
    expect(turned()).toBeCloseTo(0, 6);
  });

  it('has a ladder to its door, if that is upstairs, for as long as somebody is led in', async () => {
    jail.door = 0;
    mounted = await mountScene(createElement(Jail, opening(type)));
    const ladder = mounted.scene.getObjectByName('ladder');
    expect(!!ladder).toBe(type === 'oc6094b5');
    if (!ladder) return;
    const seen = [];
    for (const door of [0, 1, 0]) { jail.door = door; await mounted.frames(1); seen.push(ladder.visible); }
    expect(seen).toEqual([false, true, false]);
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
