// The placed pieces as they are drawn: where each stands, and what of them goes by itself (the siege engines, and a cart that
// somebody has along with them).
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);
/** (a low wall's stone is half a metre to the south of its model's middle here) */
vi.mock('@/game/collisionShapes', async (original) => {
  const real = await original<typeof import('@/game/collisionShapes')>();
  const LOW_WALL = [{ cx: 0, cy: 1, cz: 0.5, hx: 4, hy: 1, hz: 0.4 }];
  return { ...real, shapesLoaded: () => true, shapeFor: (type: string) => (type === 'mc006' ? LOW_WALL : real.shapeFor(type)) };
});
/** how often each kind of piece has been drawn */
const times = vi.hoisted((): Record<string, number> => ({}));
vi.mock('./Piece', async (original) => {
  const real = await original<typeof import('./Piece')>();
  const Piece: typeof real.default = (props) => { times[props.type] = (times[props.type] ?? 0) + 1; return real.default(props); };
  return { ...real, default: Piece };
});

import { cartLivePos, cartState, resetCarts } from '@/game/carts';
import { gameClock } from '@/game/clock';
import { standsAt } from '@/game/data/buildables';
import { turnToLook } from '@/game/data/fronts';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { bring, engineAt, restEngines, spotAhead } from '@/game/engines';
import { SOUTH } from '@/game/facing';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { PlacedBuilding } from '@/game/types';
import { groupOfKind } from '@/lib/movingParts';
import { seeThrough } from '@/lib/seeThrough';
import { click, mountScene, type Mounted } from '@/testing/scene';
import Buildings, { DestinationBuildings } from './Buildings';

const RUINS = 'template-08', { origin } = WORLD_DESTINATION_BY_ID[RUINS];
let mounted: Mounted;
const game = () => useGameStore.getState();
const frame = async (dt = 1 / 30) => { gameClock.advance(dt); await mounted.frames(1, dt); };
const placed = (over: Partial<PlacedBuilding>): PlacedBuilding => ({ id: 'b901', type: 'oc6096-4', x: 10, z: 20, rot: 0, built: 1, ...over });

/** where the model of a piece of `type` is in the world, how far it is turned (rotation.y) and how large it is */
const drawn = (type: string) => lies(mounted.scene.getObjectByName(type)!);
function lies(thing: THREE.Object3D) {
  const at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
  thing.updateWorldMatrix(true, false);
  thing.matrixWorld.decompose(at, turn, size);
  const way = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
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

describe('the pieces of a world', () => {
  const wall = (id: string, over: Partial<PlacedBuilding> = {}) => placed({ id, type: 'mc006', ...over });

  it('are those that stand in it, but for the keep, and whatever the game knows nothing of', async () => {
    useGameStore.setState({ buildings: [wall('b901'), wall('b902', { type: 'keep' }), wall('b903', { type: 'no such piece' }), wall('b904', { type: 'fence', world: RUINS })] });
    mounted = await mountScene(createElement(Buildings));
    expect(mounted.scene.children).toHaveLength(1);
    expect(drawn('mc006')).toEqual([10, 0, 19.5, 0, 1]);
    // somewhere that is drawn in a frame of its own, they are that one's (DestinationBuildings)
    await mounted.change(() => useGameStore.setState({ destination: RUINS }));
    expect(mounted.scene.children).toEqual([]);
  });

  it('are left as they are when something happens to another', async () => {
    useGameStore.setState({ buildings: [wall('b901'), wall('b902', { type: 'fence', x: 30 })] });
    mounted = await mountScene(createElement(Buildings));
    const { mc006, fence } = times, first = mounted.scene.getObjectByName('mc006');
    await mounted.change(() => useGameStore.setState(({ buildings }) => ({ buildings: [...buildings.map((b) => (b.type === 'fence' ? { ...b, x: 31 } : b)), wall('b903', { type: 'barrel' })] })));
    expect([drawn('fence')[0], drawn('barrel')[0]]).toEqual([31, 10]);
    expect([times.mc006, times.fence]).toEqual([mc006, fence + 1]);
    expect(mounted.scene.getObjectByName('mc006')).toBe(first);
  });

  it('that somebody can shut are open until then, each by itself', async () => {
    useGameStore.setState({ buildings: [wall('b901', { type: 'gate' }), wall('b902', { type: 'gate', x: 30 })], gateOpen: { b902: false } });
    mounted = await mountScene(createElement(Buildings));
    const [open, shut] = mounted.scene.children.map((piece) => lies(groupOfKind(piece, 'portcullis'))[1]);
    expect(open - shut).toBeCloseTo(3.04, 3);
  });
});

describe('a piece that is still being built', () => {
  /** where its plan is, which one sees through */
  const plan = () => {
    const found: THREE.Object3D[] = [];
    mounted.scene.traverse((thing) => { if ((thing as THREE.Mesh).material === seeThrough('planned', true).tone) found.push(thing); });
    return found.map(lies);
  };

  it('is a site where it is going to stand, as large and turned as it will be then', async () => {
    const b = placed({ type: 'mc006', rot: 1, y: 2, scale: 1.5, built: 0.4 }), { x, y, z, turn } = standsAt(b);
    expect([x, z]).toEqual([9.5, expect.closeTo(20, 9)]);
    useGameStore.setState({ buildings: [b] });
    mounted = await mountScene(createElement(Buildings));
    const at = [x, y, z, turn, 1.5].map((v) => expect.closeTo(v, 3));
    expect(plan()).toEqual([at]);
    expect(mounted.scene.getObjectByName('mc006')).toBeUndefined();
    await mounted.change(() => useGameStore.setState({ buildings: [{ ...b, built: 1 }] }));
    expect([plan(), drawn('mc006')]).toEqual([[], at]);
  });

  it.each(['oc6096-4', 'gate', 'warcart', 'quintain', 'campfire'])('%s: is one too, and nothing else until then', async (type) => {
    useGameStore.setState({ buildings: [placed({ type, built: 0 })] });
    mounted = await mountScene(createElement(Buildings));
    await frame();
    expect(plan()).toEqual([[10, 0, 20, 0, 1]]);
    expect(mounted.scene.getObjectByName(type)).toBeUndefined();
  });
});

describe('a click on a placed piece', () => {
  const b = placed({ type: 'mc006' });
  const wall = () => mounted.scene.getObjectByName('mc006')!.children[0];
  beforeEach(async () => {
    useGameStore.setState({ buildings: [b], buildMode: true, buildSelection: null, movingBuilding: null, buildTool: 'build', menuBuilding: null, panel: 'none' } as never);
    mounted = await mountScene(createElement(Buildings));
  });
  afterEach(() => useGameStore.setState({ buildMode: false, buildSelection: null, movingBuilding: null, buildTool: 'build', menuBuilding: null, panel: 'none' } as never));

  it('asks what is to be done with it, and is meant for nothing behind it', () => {
    expect(click(wall())).toEqual({ kept: true, noMenu: false });
    expect([game().menuBuilding, game().panel]).toEqual(['b901', 'buildingMenu']);
  });

  it.each([
    ['nobody is building', { buildMode: false }], ['a piece is in hand', { buildSelection: 'fence' }],
    ['another is being moved', { movingBuilding: placed({ id: 'b902' }) }], ["the wrecking tool's patch is being drawn", { buildTool: 'demolish' }],
  ])('is meant for something else while %s', (_, state) => {
    useGameStore.setState(state as never);
    expect(click(wall())).toEqual({ kept: false, noMenu: false });
    expect([game().menuBuilding, game().panel]).toEqual([null, 'none']);
  });

  it('with the right button takes it down, in the build view and nowhere else', async () => {
    useGameStore.setState({ buildMode: false });
    expect(click(wall(), 'onContextMenu')).toEqual({ kept: false, noMenu: false });
    expect(game().buildings).toEqual([b]);
    useGameStore.setState({ buildMode: true });
    let done;
    await mounted.change(() => { done = click(wall(), 'onContextMenu'); });
    expect(done).toEqual({ kept: true, noMenu: true });
    expect(game().buildings).toEqual([]);
    expect(mounted.scene.children).toEqual([]);
  });
});
