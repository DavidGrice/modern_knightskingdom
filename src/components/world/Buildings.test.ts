// The placed pieces as they are drawn: where each stands, and what of them goes by itself (the siege engines, and a cart that
// somebody has along with them).
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** (the weapons tower is all of glass here) */
vi.mock('@/game/models', async () => {
  const { models } = await import('@/testing/models'), { meshesOf } = await import('@/lib/meshesOf'), { MeshStandardMaterial } = await import('three');
  const glass = <T extends THREE.Object3D>(model: T): T => { for (const mesh of meshesOf(model)) mesh.material = new MeshStandardMaterial({ transparent: true }); return model; };
  return { ...models, useModels: (urls: readonly string[]) => models.useModels(urls).map((model, i) => (urls[i].includes('oc6094-1') ? glass(model) : model)) };
});
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);
/** how often each kind of piece has been drawn */
const times = vi.hoisted((): Record<string, number> => ({}));
vi.mock('./InstancedProps', async (original) => {
  const real = await original<typeof import('./InstancedProps')>();
  const InstancedPiece: typeof real.InstancedPiece = (props) => { times[props.type] = (times[props.type] ?? 0) + 1; return real.InstancedPiece(props); };
  return { ...real, InstancedPiece };
});

import { cartLivePos, cartState, resetCarts } from '@/game/carts';
import { gameClock } from '@/game/clock';
import { heightOf, standsAt } from '@/game/data/buildables';
import { turnToLook } from '@/game/data/fronts';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { bring, engineAt, restEngines, spotAhead } from '@/game/engines';
import { SOUTH } from '@/game/facing';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { PlacedBuilding } from '@/game/types';
import { groupOfKind } from '@/lib/movingParts';
import { seeThrough } from '@/lib/seeThrough';
import { rowsOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import Buildings, { DestinationBuildings } from './Buildings';

const RUINS = 'template-08', { origin } = WORLD_DESTINATION_BY_ID[RUINS];
let mounted: Mounted;
const game = () => useGameStore.getState();
const frame = async (dt = 1 / 30) => { gameClock.advance(dt); await mounted.frames(1, dt); };
const placed = (over: Partial<PlacedBuilding>): PlacedBuilding => ({ id: 'b901', type: 'oc6096-4', x: 10, z: 20, rot: 0, built: 1, ...over });

/** what there is of the world's pieces: a thing for all of a kind that only stand there, and one for each of the others */
const things = () => mounted.scene.children[0].children;
/** how those of a kind that only stand there are drawn: at once */
const batch = (type: string) => mounted.scene.getObjectByName(type)!.children[0] as THREE.InstancedMesh;
/** where each of those is, how far it is turned (rotation.y) and how large it is */
const rows = (type: string) => rowsOf(batch(type)).map((row) => row.map((v) => Math.round(v * 1e4) / 1e4));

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

describe('a jail', () => {
  it.each([['oc6094-2', 0], ['oc6094b5', 1]] as const)('of the kind %s is drawn with a door that moves (and with %i ladder)', async (type, ladders) => {
    useGameStore.setState({ buildings: [placed({ type })] });
    mounted = await mountScene(createElement(Buildings));
    await frame();
    expect(groupOfKind(mounted.scene.getObjectByName(type)!, 'leaf').parent).toBeTruthy();
    expect(mounted.scene.getObjectsByProperty('name', 'ladder')).toHaveLength(ladders);
  });
});

describe('the pieces of a world', () => {
  const wall = (id: string, over: Partial<PlacedBuilding> = {}) => placed({ id, type: 'mc006', ...over });

  it('are those that stand in it, but for the keep, and whatever the game knows nothing of', async () => {
    useGameStore.setState({ buildings: [wall('b901'), wall('b902', { type: 'keep' }), wall('b903', { type: 'no such piece' }), wall('b904', { type: 'fence', world: RUINS })] });
    mounted = await mountScene(createElement(Buildings));
    expect(things()).toHaveLength(1);
    expect(rows('mc006')).toEqual([[10, 0, 20.6, 0, 1]]); // (its stone is 0.6 m to the north of its model's middle)
    // somewhere that is drawn in a frame of its own, they are that one's (DestinationBuildings)
    await mounted.change(() => useGameStore.setState({ destination: RUINS }));
    expect(mounted.scene.children).toEqual([]);
  });

  it('that only stand there are drawn a kind at a time, each where it was placed, turned and as large as it was', async () => {
    const walls = [wall('b901'), wall('b902', { x: 18, rot: 1 }), wall('b903', { z: 40, y: 7.5, rot: 2, yaw: 2.7, scale: 1.5 })];
    useGameStore.setState({ buildings: [walls[0], wall('b904', { type: 'fence' }), walls[1], wall('b905', { type: 'weapons_rack' }), walls[2]] });
    mounted = await mountScene(createElement(Buildings));
    expect(things()).toHaveLength(3);
    const at = walls.map((b) => { const { x, y, z, turn, scale } = standsAt(b); return [x, y, z, turn, scale].map((v) => expect.closeTo(v, 3)); });
    expect([rows('mc006'), rows('fence')]).toEqual([at, [[10, 0, 20, 0, 1]]]);
    expect([batch('mc006').castShadow, batch('mc006').receiveShadow]).toEqual([true, true]);
  });

  it('are all there, however many of a kind there come to be', async () => {
    const run = (count: number) => Array.from({ length: count }, (_, i) => wall(`b${i}`, { x: 8 * i }));
    useGameStore.setState({ buildings: run(32) });
    mounted = await mountScene(createElement(Buildings));
    for (const count of [33, 100]) {
      await mounted.change(() => useGameStore.setState({ buildings: run(count) }));
      expect(rows('mc006').map(([x]) => x)).toEqual(run(count).map(({ x }) => x));
      expect(batch('mc006').instanceMatrix.count).toBeGreaterThanOrEqual(count);
    }
  });

  it('in another world are drawn within that', async () => {
    useGameStore.setState({ buildings: [wall('b901', { type: 'fence', x: origin.x + 4, y: 15, z: origin.z - 6, world: RUINS })], destination: RUINS });
    mounted = await mountScene(createElement(DestinationBuildings, { dest: WORLD_DESTINATION_BY_ID[RUINS] }));
    expect(rows('fence')).toEqual([[4, 15, -6, 0, 1]]);
  });

  it('are left as they are when something happens to another', async () => {
    useGameStore.setState({ buildings: [wall('b901'), wall('b902', { type: 'fence', x: 30 }), wall('b903', { type: 'fence', x: 40 })] });
    mounted = await mountScene(createElement(Buildings));
    const { mc006, fence } = times, first = batch('mc006'), fences = batch('fence'), written = first.instanceMatrix.version;
    await mounted.change(() => useGameStore.setState(({ buildings }) => ({ buildings: [...buildings.map((b) => (b.id === 'b902' ? { ...b, x: 31 } : b)), wall('b904', { type: 'barrel' })] })));
    expect([rows('fence').map(([x]) => x), rows('barrel').map(([x]) => x)]).toEqual([[31, 40], [10]]);
    expect([times.mc006, times.fence]).toEqual([mc006, fence + 1]);
    expect([batch('mc006') === first, first.instanceMatrix.version, batch('fence') === fences]).toEqual([true, written, true]);
  });

  it('that somebody can shut are open until then, each by itself', async () => {
    useGameStore.setState({ buildings: [wall('b901', { type: 'gate' }), wall('b902', { type: 'gate', x: 30 })], gateOpen: { b902: false } });
    mounted = await mountScene(createElement(Buildings));
    const [open, shut] = things().map((piece) => lies(groupOfKind(piece, 'portcullis'))[1]);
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
    expect([x, z]).toEqual([10.9, expect.closeTo(20, 9)]);
    useGameStore.setState({ buildings: [b] });
    mounted = await mountScene(createElement(Buildings));
    const at = [x, y, z, turn, 1.5].map((v) => expect.closeTo(v, 3));
    expect(plan()).toEqual([at]);
    expect(mounted.scene.getObjectByName('mc006')).toBeUndefined();
    await mounted.change(() => useGameStore.setState({ buildings: [{ ...b, built: 1 }] }));
    expect([plan(), rows('mc006')]).toEqual([[], [at]]);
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
  const REST = { buildSelection: null, movingBuilding: null, buildTool: 'build', menuBuilding: null, panel: 'none' };
  const says = (state: object) => useGameStore.setState(state as never);
  const pieces = [
    placed({ type: 'mc006' }), placed({ id: 'b902', type: 'mc006', x: 18 }), placed({ id: 'b903', type: 'warcart', x: 30 }),
    placed({ id: 'b904', type: 'oc6094-1', x: 40 }), placed({ id: 'b905', type: 'oc6094-1', x: 50 }),
  ];
  /** the middle of each, on top, and the seam between the first two */
  const [first, second, cart, , pane] = pieces.map((b) => ({ ...standsAt(b), y: heightOf(b.type) })), SEAM = 14;
  /** clicks of what lies behind the pieces */
  const behind = vi.fn();
  const click = async (at: typeof first, button?: 'left' | 'right') => { await mounted.press(at); return mounted.release(at, button); };
  const left = () => game().buildings.map(({ id }) => id);

  beforeEach(async () => {
    says({ ...REST, buildings: pieces, buildMode: true });
    const ground = createElement('mesh', { onClick: behind, onContextMenu: behind, rotation: [-Math.PI / 2, 0, 0], scale: 500 }, createElement('planeGeometry'));
    mounted = await mountScene(createElement('group', null, createElement(Buildings), ground));
    mounted.camera.position.set(20, 60, 22);
    mounted.camera.lookAt(20, 0, 21);
    behind.mockClear();
  });
  afterEach(() => mounted.change(() => says({ ...REST, buildMode: false })));

  it('asks what is to be done with it, one of many alike or not, and is meant for nothing behind it', async () => {
    for (const [at, id] of [[second, 'b902'], [first, 'b901'], [cart, 'b903'], [pane, 'b905']] as const) {
      expect(await click(at)).toBe(false);
      expect([game().menuBuilding, game().panel]).toEqual([id, 'buildingMenu']);
    }
    expect(behind).not.toHaveBeenCalled();
  });

  it.each([
    ['nobody is building', { buildMode: false }], ['a piece is in hand', { buildSelection: 'fence' }],
    ['another is being moved', { movingBuilding: placed({ id: 'b906' }) }], ["the wrecking tool's patch is being drawn", { buildTool: 'demolish' }],
  ])('is meant for something else while %s', async (_, state) => {
    await mounted.change(() => says(state));
    await click(second);
    expect([game().menuBuilding, game().panel, behind.mock.calls.length]).toEqual([null, 'none', 1]);
  });

  it('with the right button takes it down, in the build view and nowhere else', async () => {
    await mounted.change(() => says({ buildMode: false }));
    expect(await click(second, 'right')).toBe(false);
    expect([left().length, behind.mock.calls.length]).toEqual([5, 1]);
    await mounted.change(() => says({ buildMode: true }));
    expect(await click(second, 'right')).toBe(true);
    expect([left(), rows('mc006').map(([x]) => x)]).toEqual([['b901', 'b903', 'b904', 'b905'], [10]]);
    await click(pane, 'right');
    await click(first, 'right'); // (the last of its kind)
    expect([left(), mounted.scene.getObjectByName('mc006'), behind.mock.calls.length]).toEqual([['b903', 'b904'], undefined, 1]);
  });

  it('is none if it was another that the button went down over, or none', async () => {
    // the hand slips from one wall onto the next, or comes from beside them
    for (const from of [{ ...first, x: SEAM - 0.3 }, { ...second, z: 30 }]) {
      for (const button of ['left', 'right'] as const) {
        await mounted.press(from);
        expect(await mounted.release({ ...second, x: SEAM + 0.3 }, button)).toBe(false);
      }
    }
    // the view goes on under it
    await mounted.press(first);
    mounted.camera.position.x += 8;
    expect(await mounted.release(second, 'right')).toBe(false);
    expect([game().menuBuilding, left().length]).toEqual([null, 5]);
    // it stands behind another by then
    mounted.camera.position.set(14, 60, 20.6);
    mounted.camera.lookAt(14, 0, 20.6);
    await mounted.press(second);
    mounted.camera.position.set(-40, 2, 20.6);
    mounted.camera.lookAt(14, 2, 20.6);
    expect(await mounted.release(second, 'right')).toBe(false);
    expect([game().menuBuilding, left().length]).toEqual([null, 5]);
    // (but no hand is quite still)
    mounted.camera.position.set(20, 60, 22);
    mounted.camera.lookAt(20, 0, 21);
    await mounted.press(second);
    await mounted.release({ ...second, x: SEAM + 0.3 });
    expect(game().menuBuilding).toBe('b902');
  });
});
