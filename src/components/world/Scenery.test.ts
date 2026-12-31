// What stands about in a world, as it is drawn: all that game/scenery.ts has there, each thing where that has it.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./Campfire', async () => {
  const { createElement } = await import('react');
  return { default: () => createElement('object3D', { name: 'campfire' }) };
});
vi.mock('./Torch', async () => {
  const { createElement } = await import('react');
  return { default: () => createElement('object3D', { name: 'torch' }) };
});
/** (looked at every frame, where the page asks its window for them) */
vi.mock('@/components/hud/useRafPoll', async () => {
  const { useFrame } = await import('@react-three/fiber');
  return { useRafPoll: (_: number, look: () => void) => useFrame(look) };
});

import { CEDRICS_CAMP, isMade, MADE, MODELS, type SetDown } from '@/game/data/dressing';
import { layOut } from '@/game/data/builds';
import { CEDRICS_ENGINES } from '@/game/data/cedricsEngines';
import { CAMP_PARTS, HIDEOUTS, HIDEOUT_AT } from '@/game/data/hideouts';
import { CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD } from '@/game/data/world';
import { WORLD_DESTINATIONS, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { groundYIn, mountGround, unmountGround } from '@/game/ground';
import { BURN_SECONDS, campBurn, resetCampBurn } from '@/game/hideoutCamp';
import { tendCastle } from '@/game/castleGates';
import { CASTLE_AT } from '@/game/data/castles';
import { worldEnv } from '@/game/env';
import { playerState } from '@/game/playerState';
import { COUNTRYSIDE, sceneryIn } from '@/game/scenery';
import { BRIDGE } from '@/game/realm/country';
import { SIGNPOSTS } from '@/game/realm/signposts';
import { siegeState } from '@/game/siegeCamp';
import { useGameStore } from '@/game/store/gameStore';
import { campPlaces, campSpot } from '@/game/strongholdSiege';
import { strongholdSite } from '@/game/strongholds';
import { ownToWorld } from '@/lib/math';
import { meshesOf } from '@/lib/meshesOf';
import { groupOfKind } from '@/lib/movingParts';
import { plate } from '@/testing/ground';
import { boxOf } from '@/testing/measure';
import { mountScene, type Mounted } from '@/testing/scene';
import { kindsOf } from './Dressing';
import Scenery from './Scenery';

const [SITE] = HIDEOUTS, ENGINES = CEDRICS_ENGINES.flatMap(({ of }) => of).length;
/** what stands in a place, but for what is by the roads out in the open country */
const standsIn = (world: string | null) => sceneryIn(world).filter((it) => !COUNTRYSIDE.includes(it));
const NOTHING = { destination: null, completedQuests: [], defeatedCedric: false, hideouts: [], dayCount: 5 };
let mounted: Mounted | null = null;
beforeEach(() => { useGameStore.setState(NOTHING); Object.assign(playerState, { x: 0, z: 0 }); });
afterEach(() => { Object.assign(playerState, { x: 0, z: 0 }); });
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  resetCampBurn();
  siegeState.on = null;
  useGameStore.setState(NOTHING);
  unmountGround();
});

/** goes to a world, whose ground rises to the east */
async function visit(world: string | null): Promise<void> {
  if (world) mountGround(world, plate(WORLD_DESTINATION_BY_ID[world].origin.x, 20, WORLD_DESTINATION_BY_ID[world].origin.z, 330, 0.05));
  useGameStore.setState({ destination: world });
  mounted = await mountScene(createElement(Scenery));
}
/** What there is of each setting, by the group that has it: one for each thing that is drawn by itself, and then one for each
 *  kind that there are many of. */
const drawn = (): THREE.Object3D[][] => {
  mounted!.scene.updateMatrixWorld(true);
  return mounted!.scene.children.map((setting) => setting.children);
};
const count = () => drawn().reduce((sum, things) => sum + things.length, 0);
/** a thing's model, or the first of what the game makes it of */
const what = (group: THREE.Object3D) => group.children[0]?.name;

describe('what stands about in a world', () => {
  it('is all there, each thing where it was set down and turned as it was, on the ground there', async () => {
    for (const world of [null, 'template-01', 'template-02', 'template-03', 'template-05', 'template-06', 'template-07']) {
      await visit(world);
      const list = standsIn(world), where = world ?? 'home';
      expect(drawn().map((things) => things.length), where).toEqual(list.map(({ of }) => kindsOf(of).alone.length + kindsOf(of).many.length));
      expect(list.map(({ of }) => kindsOf(of).many.reduce((sum, [, nodes]) => sum + nodes.length, kindsOf(of).alone.length))).toEqual(list.map(({ of }) => of.length));
      list.forEach(({ x, z, y, yaw: turn = 0, of }, i) => kindsOf(of).alone.forEach((thing: SetDown, k) => {
        const group = drawn()[i][k], at = ownToWorld({ x, z, turn }, thing.x, thing.z);
        const front = new THREE.Vector3(0, 0, 1).transformDirection(group.matrixWorld), looks = turn + (thing.yaw ?? 0);
        const { x: gx, y: gy, z: gz } = group.getWorldPosition(new THREE.Vector3()), foot = y ?? groundYIn(world, x, z);
        expect([gx, gy, gz], `${thing.what} at ${where}`).toEqual([expect.closeTo(at.x, 6), expect.closeTo(foot + (thing.y ?? 0), 6), expect.closeTo(at.z, 6)]);
        expect([front.x, front.z], `${thing.what} at ${where}`).toEqual([expect.closeTo(Math.sin(looks), 6), expect.closeTo(Math.cos(looks), 6)]);
        expect(group.matrixWorld.determinant() < 0).toBe(!!thing.mirrored);
        if (!isMade(thing.what)) expect(what(group)).toBe(MODELS[thing.what].model);
      }));
      // those that are drawn all at once: a row for each
      list.forEach(({ x, z, y, yaw: turn = 0, of }, i) => kindsOf(of).many.forEach(([build, nodes], k) => {
        const batch = drawn()[i][kindsOf(of).alone.length + k] as THREE.InstancedMesh, [, high] = layOut(build).size, row = new THREE.Matrix4();
        expect([batch.isInstancedMesh, batch.count], where).toEqual([true, nodes.length]);
        nodes.forEach((node, n) => {
          batch.getMatrixAt(n, row);
          const to = row.premultiply(batch.matrixWorld), at = ownToWorld({ x, z, turn }, node.x, node.z), foot = (y ?? groundYIn(world, x, z)) + (node.y ?? 0);
          const { min, max } = new THREE.Box3().setFromBufferAttribute(batch.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(to);
          expect([(min.x + max.x) / 2, min.y, max.y, (min.z + max.z) / 2], `${n} at ${where}`).toEqual([at.x, foot, foot + high, at.z].map((v) => expect.closeTo(v, 3)));
          const front = new THREE.Vector3(0, 0, 1).transformDirection(to), looks = turn + node.yaw;
          expect([front.x, front.z], `${n} at ${where}`).toEqual([expect.closeTo(Math.sin(looks), 6), expect.closeTo(Math.cos(looks), 6)]);
        });
      }));
      await mounted!.unmount();
      mounted = null;
      unmountGround();
    }
  });

  it('is no more than its list has, at home and in every other world', async () => {
    for (const world of [null, ...WORLD_DESTINATIONS.map(({ id }) => id)]) {
      useGameStore.setState({ destination: world });
      mounted = await mountScene(createElement(Scenery));
      expect(mounted.scene.children, `${world}`).toHaveLength(standsIn(world).length);
      await mounted.unmount();
      mounted = null;
    }
  });

  it('is by the roads of the open country as one comes by there, and not all of it at once', async () => {
    Object.assign(playerState, { x: BRIDGE.x + 100, z: BRIDGE.z });
    await visit(null);
    await mounted!.frames(1);
    const near = () => mounted!.scene.children.slice(standsIn(null).length).map(({ position: { x, z } }) => [x, z]);
    const by = (x: number, z: number) => COUNTRYSIDE.filter((it) => Math.hypot(it.x - x, it.z - z) < 420).map((it) => [it.x, it.z]);
    expect(near()).toEqual(by(BRIDGE.x + 100, BRIDGE.z));
    expect(near()[0]).toEqual([COUNTRYSIDE[0].x, COUNTRYSIDE[0].z]);
    Object.assign(playerState, { x: SIGNPOSTS[7].x, z: SIGNPOSTS[7].z });
    await mounted!.frames(1);
    expect(near()).toEqual([[SIGNPOSTS[7].x, SIGNPOSTS[7].z]]);
    // nor is any of it there for whoever is behind a door
    await mounted!.change(() => useGameStore.setState({ destination: 'arena' }));
    await mounted!.frames(1);
    expect(drawn()).toHaveLength(0);
  });

  it('comes and goes as the game does', async () => {
    Object.assign(playerState, { x: CEDRIC_CAMP.x, z: CEDRIC_CAMP.z });
    await visit(CEDRIC_WORLD);
    const before = count(), first = drawn().length; // (his castle, and the walls)
    await mounted!.change(() => useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST] }));
    await mounted!.frames(1);
    expect(count()).toBe(before + CEDRICS_CAMP.length + ENGINES);
    const camp = mounted!.scene.children[first], [tower] = drawn()[first];
    expect([camp.position.x, camp.position.z]).toEqual([CEDRIC_CAMP.x, CEDRIC_CAMP.z]);
    // what was there stays as it is while something is added
    await mounted!.change(() => useGameStore.setState({ defeatedCedric: true }));
    await mounted!.frames(1);
    expect(count()).toBeGreaterThan(before + CEDRICS_CAMP.length + ENGINES);
    expect(drawn()[first][0]).toBe(tower);
  });
});

describe("a world's castle", () => {
  it('has its drawbridge wound up before the eyes of whoever is there, and is the same castle after', async () => {
    const { x, z } = CASTLE_AT['template-01'], bridge = () => groupOfKind(mounted!.scene, 'drawbridge');
    const turned = () => 2 * Math.acos(Math.min(1, Math.abs(bridge().quaternion.w))), before = worldEnv.time;
    worldEnv.time = 0.5;
    tendCastle('template-01', x, z - 30);
    await visit('template-01');
    const as = bridge();
    expect(turned()).toBe(0);
    worldEnv.time = 0.95;
    tendCastle('template-01', x, z - 30);
    await mounted!.frames(10, 0.05);
    expect(bridge()).toBe(as);
    expect(turned()).toBeGreaterThan(0.1);
    expect(turned()).toBeLessThan(1);
    await mounted!.frames(100, 0.05);
    expect(turned()).toBeCloseTo(2 * Math.PI / 3, 5);
    worldEnv.time = before;
    tendCastle(null, 0, 0);
  });
});

describe('what the game makes itself', () => {
  /** the box of each thing of a kind that is drawn by itself in a world */
  const boxes = (world: string, kind: SetDown['what']) => standsIn(world).flatMap(({ of }, i) => (
    kindsOf(of).alone.flatMap((thing, k) => (thing.what === kind ? { thing, box: boxOf(drawn()[i][k]), group: drawn()[i][k] } : []))
  ));
  /** (what is laid of bricks has its colours on its corners: lib/fold.ts) */
  const colours = (group: THREE.Object3D) => {
    const all = new Set<string>(), told = ({ r, g, b }: THREE.Color) => all.add(`#${new THREE.Color(r, g, b).getHexString()}`);
    for (const { geometry: { attributes: { color } }, material } of meshesOf(group)) {
      if (color) for (let i = 0; i < color.count; i++) told(new THREE.Color().fromBufferAttribute(color as THREE.BufferAttribute, i));
      else told((material as THREE.MeshStandardMaterial).color);
    }
    return [...all];
  };

  it('is as large as it is said to be', async () => {
    for (const [world, kind] of [['template-01', 'dais'], ['template-02', 'flagpole'], ['template-07', 'plinth']] as const) {
      await visit(world);
      const [{ group }] = boxes(world, kind);
      group.parent!.rotation.set(0, 0, 0);
      group.rotation.set(0, 0, 0);
      expect(boxOf(group).getSize(new THREE.Vector3()).toArray(), kind).toEqual(MADE[kind].map((v) => expect.closeTo(v, 4)));
      await mounted!.unmount();
      mounted = null;
    }
  });

  it('has the cloth of a pennant and of a tent in the colour it was given', async () => {
    await visit('template-02');
    const pennants = boxes('template-02', 'flag'), poles = boxes('template-02', 'flagpole');
    for (const [i, { thing, group, box }] of pennants.entries()) {
      expect(colours(group)).toEqual([thing.colour]);
      expect(box.min.y).toBeCloseTo(poles[i].box.max.y, 3); // at the top of its pole
    }
    await mounted!.unmount();
    useGameStore.setState({ hideouts: [{ destination: SITE.destination, strength: 1, scouted: true, burntUntil: 0, lastGrowthDay: 0 }] });
    await visit(SITE.destination);
    const tents = () => boxes(SITE.destination, 'tent').map(({ group }) => colours(group)[0]), before = tents();
    expect(before).toEqual(CAMP_PARTS.filter(({ of }) => of[0].what === 'tent').map(({ of }) => of[0].colour));
    // smoke blackens it as it burns, and then it is gone
    campBurn.site = SITE.destination;
    campBurn.parts = { tent_w: BURN_SECONDS };
    await mounted!.frames(1);
    expect(tents()).toEqual([expect.not.stringMatching(before[0]), before[1], before[2]]);
    campBurn.parts = { tent_w: 0 };
    await mounted!.frames(1);
    expect(tents()).toEqual([before[1], before[2]]);
  });

  it('is, in a camp of besiegers, a pile of round stones: two rows of six, each of the upper ones on two others', async () => {
    const { destination, groundY } = HIDEOUT_AT['template-06'], walls = strongholdSite(HIDEOUT_AT['template-06'], 4);
    const camp = campSpot(walls, () => groundY, () => true)!;
    siegeState.on = { destination, stage: 'camp', camp, ...campPlaces(walls, camp), crews: [], sally: { spawnTimer: 40 } };
    await visit(destination);
    const stones: THREE.Vector3[] = [];
    mounted!.scene.traverse((o) => { if (o.name.startsWith('stone')) stones.push(o.getWorldPosition(new THREE.Vector3())); });
    expect(stones).toHaveLength(12);
    const lowest = Math.min(...stones.map(({ y }) => y));
    expect(lowest - camp.y).toBeCloseTo(0.2); // (half as high as one is thick)
    for (const stone of stones) {
      const below = stones.filter((other) => other.y < stone.y - 0.01 && other.distanceTo(stone) < 0.401);
      expect(below).toHaveLength(stone.y > lowest + 0.01 ? 2 : 0);
      for (const other of stones) if (other !== stone) expect(other.distanceTo(stone)).toBeGreaterThan(0.399);
    }
  });
});

it('no two settings of a world are at one spot, by which they are told apart', () => {
  useGameStore.setState({ completedQuests: [CEDRIC_REVEAL_QUEST], defeatedCedric: true });
  for (const { id } of [{ id: null }, ...Object.values(WORLD_DESTINATION_BY_ID)]) {
    const spots = sceneryIn(id).map(({ x, z }) => `${x} ${z}`);
    expect(new Set(spots).size, `${id}`).toBe(spots.length);
  }
});
