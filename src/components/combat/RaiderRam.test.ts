import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rebuildNav } from '@/game/navgrid';
import { WRECK_SECONDS } from '@/game/raiderProps';
import { RAM_AXES, raiderRamState, resetRaiderRam } from '@/game/raiderRam';
import { useGameStore } from '@/game/store/gameStore';
import { meshesOf } from '@/lib/meshesOf';
import { loadObjMtl } from '@/lib/obj/load';
import { standUpright } from '@/lib/obj/standUpright';
import { UNIT } from '@/lib/scale';
import { hasFile } from '@/testing/assets';
import { mountScene, type Mounted } from '@/testing/scene';
import RaiderRam from './RaiderRam';

const H = vi.hoisted(() => ({ rolled: (): number => 0 }));
vi.mock('../world/RiggedProp', async () => {
  const { createElement: make } = await import('react');
  return {
    default: ({ assetId, rolled }: { assetId: string; rolled: () => number }) => {
      H.rolled = rolled;
      return make('object3D', { name: assetId });
    },
  };
});

const CART = '/assets/props/objrig/';
let world: Mounted;
/** the cart as it is drawn, its axes at its own +x */
const cart = () => world.scene.getObjectByName('oc4806')!;
const spot = (x: number, y = 0, z = 0) => cart().localToWorld(new THREE.Vector3(x, y, z));
/** the way its axes point, as a turn about the world's y */
const ahead = () => { const way = spot(1).sub(spot(0)); return Math.atan2(-way.x, -way.z); };
const between = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** a frame of it, and the way it has gone in that */
async function roll(dt = 1 / 30) {
  const { x, z } = raiderRamState;
  await world.frames(1, dt);
  return Math.atan2(x - raiderRamState.x, z - raiderRamState.z);
}
const shown = () => { let on = true; cart().traverseAncestors((o) => { on &&= o.visible; }); return on; };

beforeEach(async () => {
  useGameStore.setState({ buildings: [], nodes: [], keep: null, sites: [], destination: null, paused: false } as never);
  rebuildNav([]);
  resetRaiderRam(30, 0);
  world = await mountScene(createElement(RaiderRam));
});
afterEach(async () => { await world.unmount(); raiderRamState.active = false; });

describe("the raiders' ram", () => {
  it('rolls axes first, its wheels turning by the way it has come', async () => {
    const going = await roll();
    expect([shown(), between(ahead(), going) < 1e-6]).toEqual([true, true]);
    expect([spot(0).x, spot(0).z]).toEqual([expect.closeTo(raiderRamState.x, 6), expect.closeTo(raiderRamState.z, 6)]);
    for (let i = 0; i < 29; i++) await roll();
    expect(H.rolled()).toBeCloseTo(1.3, 2); // (its pace, a metre and a third a second)
  });

  it('comes round to another way a little each frame, and not with a jerk', async () => {
    await roll();
    Object.assign(raiderRamState, { x: 0, z: 30, routeT: 0 }); // (off to another side of home: a quarter turn)
    let turned = 0, last = ahead(), going = last;
    for (let t = 0; t < 1.5; t += 1 / 30) {
      going = await roll();
      expect(between(ahead(), last)).toBeLessThan(1.2 / 30 + 1e-6);
      turned += between(ahead(), last);
      last = ahead();
    }
    expect([turned > 1, between(last, going) < 0.05]).toEqual([true, true]);
  });

  it('tips over onto its axes when it is broken, about its axle, rolls no further, and is gone after a while', async () => {
    await roll();
    const { x, z } = raiderRamState, hub = [-27.6 * UNIT, 16.2 * UNIT] as const, axle = spot(...hub);
    raiderRamState.wrecked = true;
    await world.frames(6, 0.05); // a third of the way over
    expect([spot(RAM_AXES, 1.2).y > 0.6, spot(RAM_AXES, 1.2).y < 1]).toEqual([true, true]);
    await world.frames(20, 0.05);
    expect([raiderRamState.x, raiderRamState.z]).toEqual([x, z]);
    expect(spot(...hub).distanceTo(axle)).toBeLessThan(1e-9);
    expect(spot(RAM_AXES, 1.2).y).toBeCloseTo(0, 0); // (its axes are 1.2 m up as it rolls)
    await world.frames(Math.ceil(WRECK_SECONDS / 0.05), 0.05);
    expect([shown(), raiderRamState.active]).toEqual([false, false]);
  });

  it('another raid has another one, upright, and at once the way it goes', async () => {
    await roll();
    raiderRamState.wrecked = true;
    await world.frames(200, 0.05);
    resetRaiderRam(0, -30);
    const going = await roll();
    expect([shown(), between(ahead(), going) < 1e-6, spot(0, 1).y]).toEqual([true, true, expect.closeTo(1, 9)]);
  });

  it.skipIf(!hasFile(`${CART}oc4806.obj`))('is as long as its model, whose wheels and axes are on the ground when it lies there (this machine only)', async () => {
    const model = standUpright('oc4806', await loadObjMtl(CART, 'oc4806'));
    expect(new THREE.Box3().setFromObject(model).max.x).toBeCloseTo(RAM_AXES, 2);
    cart().add(model);
    raiderRamState.wrecked = true;
    await world.frames(30, 0.05);
    model.updateWorldMatrix(true, true);
    const corner = new THREE.Vector3(), lowest = { wheels: Infinity, axes: Infinity };
    for (const mesh of meshesOf(model)) {
      const at = mesh.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) {
        const { y } = corner.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
        const part = cart().worldToLocal(corner).x > 1.5 ? 'axes' : 'wheels';
        lowest[part] = Math.min(lowest[part], y);
      }
    }
    expect(lowest).toEqual({ wheels: expect.closeTo(0, 1), axes: expect.closeTo(0, 1) });
  });
});
