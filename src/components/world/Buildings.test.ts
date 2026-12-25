// The placed pieces as they are drawn: where each stands, and what of them goes by itself (the siege engines, and a cart that
// somebody has along with them).
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./PropModel', async () => (await import('@/testing/scene')).props);
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);

import { cartLivePos, cartState, resetCarts } from '@/game/carts';
import { gameClock } from '@/game/clock';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import { turnToLook } from '@/game/data/fronts';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { bring, engineAt, restEngines, spotAhead } from '@/game/engines';
import { SOUTH } from '@/game/facing';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { PlacedBuilding } from '@/game/types';
import { mountScene, type Mounted } from '@/testing/scene';
import Buildings, { DestinationBuildings } from './Buildings';

const RUINS = 'template-08', { origin } = WORLD_DESTINATION_BY_ID[RUINS];
let mounted: Mounted;
const game = () => useGameStore.getState();
const frame = async (dt = 1 / 30) => { gameClock.advance(dt); await mounted.frames(1, dt); };
const placed = (over: Partial<PlacedBuilding>): PlacedBuilding => ({ id: 'b901', type: 'oc6096-4', x: 10, z: 20, rot: 0, built: 1, ...over });

/** where the model of a piece of `type` is in the world, how far it is turned (rotation.y) and how large it is */
function drawn(type: string) {
  const thing = mounted.scene.getObjectByName(BUILDABLE_BY_ID[type].model!)!;
  const at = new THREE.Vector3(), lies = new THREE.Quaternion(), size = new THREE.Vector3();
  thing.updateWorldMatrix(true, false);
  thing.matrixWorld.decompose(at, lies, size);
  const way = new THREE.Vector3(0, 0, 1).applyQuaternion(lies);
  return [...at.toArray(), Math.atan2(way.x, way.z), size.x].map((v) => Math.round(v * 1e4) / 1e4);
}

beforeEach(() => useGameStore.setState({ buildings: [], destination: null }));
afterEach(async () => {
  await mounted.unmount();
  resetCarts();
  runSessionResetHooks();
  useGameStore.setState({ buildings: [], destination: null });
});

describe('a placed siege engine', () => {
  it('stands where it was placed, turned and as large as it was, and moves while somebody works it', async () => {
    const b = placed({ rot: 1, y: 2, scale: 1.5 });
    useGameStore.setState({ buildings: [b] });
    mounted = await mountScene(createElement(Buildings));
    await frame();
    expect(drawn('oc6096-4')).toEqual([10, 2, 20, 1.5708, 1.5]);
    const e = engineAt(b); // (its front is its +z, so it looks east)
    bring(e, spotAhead(e, SOUTH), 9, 1);
    await frame();
    expect(drawn('oc6096-4')).toEqual([10, 2, 20, expect.closeTo(0, 2), 1.5]); // (its arm stands a little to one side)
    for (let i = 0; i < 80; i++) { gameClock.advance(0.05); restEngines(0.05); } // it is left, and goes back to how it stood
    await frame();
    expect(drawn('oc6096-4')).toEqual([10, 2, 20, 1.5708, 1.5]);
  });

  it('in another world is drawn within that, and is worked there all the same', async () => {
    const b = placed({ x: origin.x + 4, z: origin.z - 6, y: 15, world: RUINS });
    useGameStore.setState({ buildings: [b], destination: RUINS });
    mounted = await mountScene(createElement(DestinationBuildings, { dest: WORLD_DESTINATION_BY_ID[RUINS] }));
    const e = engineAt(b);
    bring(e, spotAhead(e, e.stands + 1), 9, 1);
    await frame();
    expect(drawn('oc6096-4')).toEqual([4, 15, -6, expect.closeTo(1, 2), 1]);
  });
});

describe('a rack of weapons', () => {
  it('stands where it was placed, with the weapons the figures have before its rail', async () => {
    useGameStore.setState({ buildings: [placed({ type: 'weapons_rack', rot: 1, y: 1 })] });
    mounted = await mountScene(createElement(Buildings));
    await frame();
    // turned a quarter, what is before it is to the east
    const spears: THREE.Object3D[] = [];
    mounted.scene.traverse((o) => { if (o.name === 'spear') spears.push(o); });
    expect(spears).toHaveLength(2);
    for (const spear of spears) {
      const at = spear.getWorldPosition(new THREE.Vector3());
      expect([at.x > 10, at.x < 10.3, at.y > 1.5, Math.abs(at.z - 20) < 0.95]).toEqual([true, true, true, true]);
    }
  });
});

describe('a cart', () => {
  it.each(['warcart', 'bladecart', 'oc6096-1', 'oc6032b3', 'c3_cannon'])('%s: is drawn where it was left; along with the player where it is by now; and at its own size', async (type) => {
    useGameStore.setState({ buildings: [placed({ type, yaw: 0.4, y: 1, scale: 1.25 })] });
    mounted = await mountScene(createElement(Buildings));
    expect(drawn(type)).toEqual([10, 1, 20, 0.4, 1.25]); // (at once: not only from the first frame on)
    cartState.pushingId = 'b901';
    cartLivePos.b901 = { x: 14, y: 3, z: 12, turn: turnToLook(type, 1) };
    await frame();
    const [x, y, z, turn, size] = drawn(type);
    expect([x, y, z, size]).toEqual([14, 3, 12, 1.25]);
    expect(Math.cos(turn - turnToLook(type, 1))).toBeCloseTo(1, 6);
    // let go, it is a placed piece again, where it had got to
    await mounted.change(() => {
      cartState.pushingId = null;
      game().settleCart('b901');
    });
    expect(cartLivePos.b901).toBeUndefined();
    await frame();
    expect(drawn(type).slice(0, 3)).toEqual([14, 3, 12]);
    expect(Math.cos(drawn(type)[3] - turnToLook(type, 1))).toBeCloseTo(1, 6);
  });

  it('in another world is drawn within that, wherever it has been taken', async () => {
    useGameStore.setState({ buildings: [placed({ type: 'warcart', x: origin.x + 4, z: origin.z, world: RUINS })], destination: RUINS });
    mounted = await mountScene(createElement(DestinationBuildings, { dest: WORLD_DESTINATION_BY_ID[RUINS] }));
    expect(drawn('warcart').slice(0, 3)).toEqual([4, 0, 0]);
    cartLivePos.b901 = { x: origin.x + 9, y: 2, z: origin.z + 1, turn: 0 };
    await frame();
    expect(drawn('warcart')).toEqual([9, 2, 1, 0, 1]);
  });
});
