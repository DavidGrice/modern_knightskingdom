import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, Fragment } from 'react';
import * as THREE from 'three';

vi.mock('../world/PropModel', async () => (await import('@/testing/scene')).props);

import { gameClock } from '@/game/clock';
import { BUILDABLES } from '@/game/data/buildables';
import { engineOf } from '@/game/data/engines';
import { turnToLook } from '@/game/data/fronts';
import { bring, newEngine, SHOT_R, spotAhead, type EngineAtWork } from '@/game/engines';
import { layHomeGround, mountGround, unmountGround } from '@/game/ground';
import { letFly, useSiegeStore } from '@/game/siege';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig } from '@/game/types';
import { audio } from '@/lib/audio';
import { groupOf } from '@/lib/engineParts';
import { block, plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import { shotAt } from '@/testing/siege';
import Engine from '../world/Engine';
import EngineShots from './EngineShots';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const RUINS = 'template-08';
const ENGINES = BUILDABLES.map(({ id }) => id).filter(engineOf);
let mounted: Mounted;
const shots = () => useSiegeStore.getState().shots;
const frame = async (dt = 1 / 60) => { gameClock.advance(dt); await mounted.frames(1, dt); };

/** what flies through the scene: beside the engines, not on them */
const flying = () => mounted.scene.children.filter(({ name }) => /^(stone|barrel|bolt|missile) /.test(name));
/** where a thing is in the world, how it lies there, and how large it is */
const placeOf = (thing: THREE.Object3D) => {
  const at = new THREE.Vector3(), lies = new THREE.Quaternion(), size = new THREE.Vector3();
  thing.updateWorldMatrix(true, false);
  thing.matrixWorld.decompose(at, lies, size);
  return { at, lies, size: size.x };
};

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ notify: () => {}, buildings: [] } as never);
});
afterEach(async () => {
  await mounted.unmount();
  layHomeGround(null);
  unmountGround();
  vi.restoreAllMocks();
});

describe('what a siege engine has let go', () => {
  /** the height at which a shot that is dropped from `from` bursts, over whatever ground is there */
  async function dropped(from: number, world: string | null = null): Promise<number> {
    const shot = shotAt(0, 0, { at: gameClock.now(), flown: 0, pos: { x: 0, y: from, z: 0 }, vel: { x: 0, y: 0, z: 0 }, world });
    await mounted.change(() => useSiegeStore.setState({ shots: [shot] }));
    for (let i = 0; i < 400 && shots().length; i++) await frame(1 / 120);
    return shot.pos.y;
  }
  // (it falls up to 15 cm in one of these frames)
  const at = (y: number, ground: number) => { expect(y).toBeGreaterThan(ground - 0.2); expect(y).toBeLessThan(ground + SHOT_R + 0.05); };

  it('bursts on the ground under it: the meadow, a hill at home, the land of another world', async () => {
    mounted = await mountScene(createElement(EngineShots));
    at(await dropped(12), 0);
    layHomeGround(block(0, 0, 8, 8, 6));
    at(await dropped(18), 6);
    mountGround(RUINS, plate(0, 15, 0, 60));
    await mounted.change(() => useGameStore.setState({ destination: RUINS }));
    at(await dropped(27, RUINS), 15);
  });

  it('flies in every world, and is seen in the one the player is in', async () => {
    mounted = await mountScene(createElement(EngineShots));
    /** one on its way straight up at (x, 0) */
    const up = (id: number, x: number, world: string | null) => (
      shotAt(x, 0, { id, at: gameClock.now(), flown: 0, pos: { x, y: 1, z: 0 }, vel: { x: 0, y: 10, z: 0 }, world })
    );
    await mounted.change(() => useSiegeStore.setState({ shots: [up(1, 5, null), up(2, 9, RUINS)] }));
    await frame(0.5);
    expect(shots().map(({ pos }) => pos.y)).toEqual([4.5, 4.5]);
    expect(flying().map(({ position: { x, y }, visible }) => [x, y, visible])).toEqual([[5, 4.5, true]]);
    await mounted.change(() => useGameStore.setState({ destination: RUINS }));
    await frame(0.1);
    expect(flying().map(({ position: { x }, visible }) => [x, visible])).toEqual([[9, true]]);
  });

  it('goes on its way while the game is not on the screen, and is where it has got to when it is there again', async () => {
    mounted = await mountScene(createElement(EngineShots));
    const shot = shotAt(0, 0, { at: gameClock.now(), flown: 0, pos: { x: 0, y: 40, z: 0 }, vel: { x: 6, y: 0, z: 0 } });
    await mounted.change(() => useSiegeStore.setState({ shots: [shot] }));
    await frame(0.5);
    await mounted.unmount();
    gameClock.advance(1);
    mounted = await mountScene(createElement(EngineShots));
    await frame(0.5);
    expect(shot).toMatchObject({ flown: expect.closeTo(2, 6), pos: { x: expect.closeTo(12, 6), y: expect.closeTo(40 - 6 * 4, 6) } });
  });
});

describe('the load of an engine, as it is let go', () => {
  /** an engine drawn as it stands somewhere, turned on something to one side of it, and what is on its way from it */
  async function setUp(type: string, stands: number, aside: number, scale: number) {
    const e: EngineAtWork = newEngine(type, { x: 12, y: 3, z: -7 }, stands, scale);
    const { x, y, z } = e, aim = { ...spotAhead(e, stands + aside), y: 1 };
    bring(e, aim, Infinity, 1);
    expect(bring(e, aim, Infinity, 1), type).toBe(true); // (one that has its bows beside it finds them moved by then)
    const nth = e.next, model = createElement(Engine, { type, work: () => e, position: [x, y, z], yaw: turnToLook(type, stands), scale });
    mounted = await mountScene(createElement(Fragment, null, model, createElement(EngineShots)));
    await frame(0);
    const onIt = groupOf(mounted.scene.children[0], engineOf(type)!.throwers[nth].parts.load)!;
    expect([onIt.visible, flying().length], type).toEqual([true, 0]);
    await mounted.change(() => letFly(e, { byPlayer: true }, aim));
    return { shot: shots()[0], onIt, thing: flying()[0], aim };
  }
  const takeDown = async () => {
    useSiegeStore.setState({ shots: [] });
    await mounted.unmount();
  };
  afterEach(async () => { mounted = await mountScene(null); });

  it('is the very thing that lay on it, and flies off from where its arm has it then: of every engine, however it stands and is turned', async () => {
    for (const [i, type] of ENGINES.entries()) {
      const stands = i * 1.1 - 2, aside = i * 0.7 - 3;
      const { shot, onIt, thing } = await setUp(type, stands, aside, i % 3 ? 1 : 1.5);
      gameClock.advance(shot.wait);
      await mounted.frames(1);
      const was = placeOf(onIt), is = placeOf(thing);
      expect([thing.name, is.size], type).toEqual([onIt.name, expect.closeTo(was.size, 6)]);
      expect(is.at.distanceTo(was.at), type).toBeLessThan(1e-6);
      // (a bolt and a missile have their nose where they go at once, though that is not quite as they lay)
      const { vel: { x, y, z }, load: { nth, look } } = shot, lay = new THREE.Vector3(-Math.sin(look), 0, -Math.cos(look));
      const off = engineOf(type)!.throwers[nth].arm ? 0 : lay.angleTo(new THREE.Vector3(x, y, z));
      expect(off, type).toBeLessThan(0.3);
      expect(is.lies.angleTo(was.lies), type).toBeCloseTo(off, 2);
      await takeDown();
    }
  });

  it('is seen on the engine until then and in the air from then on, and never both or neither', async () => {
    for (const type of ['oc6096-4', 'oc6096b3', 'oc4801', 'cannon']) {
      const { shot, onIt, thing } = await setUp(type, 0.4, 0.8, 1), seen: string[] = [];
      while (shots().length && gameClock.now() - shot.at < 1100) { // (then the next one is laid on it)
        await frame();
        seen.push(`${onIt.visible ? 'on it' : ''}${thing.visible ? 'in the air' : ''}`);
        expect(thing.visible, type).toBe(shot.flown > 0);
      }
      const { arm } = engineOf(type)!.throwers[0];
      expect(seen.filter((what, i) => what !== seen[i - 1]), type).toEqual([...(arm ? ['on it'] : []), 'in the air']);
      await takeDown();
    }
  });

  it('goes nose first all the way, a bolt and a missile, and a stone goes on turning over as its arm turned it', async () => {
    for (const type of ENGINES) {
      const { shot, thing, aim } = await setUp(type, 1, 2, 1), { parts: { load, arm: turns }, arm } = engineOf(type)!.throwers[shot.load.nth];
      gameClock.advance(shot.wait);
      await mounted.frames(1);
      const nose = new THREE.Vector3(), way = new THREE.Vector3(), before = new THREE.Quaternion().copy(thing.quaternion);
      for (let i = 0; i < 4; i++) {
        gameClock.advance(shot.seconds / 5);
        await mounted.frames(1);
        way.copy(shot.vel as THREE.Vector3).normalize();
        if (arm) {
          // about its arm's axle, as fast as the arm went, so that what was on top goes ahead
          const turned = thing.quaternion.angleTo(before), pace = Math.hypot(shot.vel.x, shot.vel.z) / arm.length;
          const full = ((pace * shot.seconds) / 5) % (2 * Math.PI);
          expect(turned, type).toBeCloseTo(Math.min(full, 2 * Math.PI - full), 4);
          const axle = new THREE.Vector3().fromArray(turns!.axle!).normalize().applyQuaternion(thing.quaternion);
          expect(Math.abs(axle.dot(way)), type).toBeLessThan(1e-6);
          before.copy(thing.quaternion);
        } else {
          nose.fromArray(load.nose!).normalize().applyQuaternion(thing.quaternion);
          expect(nose.distanceTo(way), type).toBeLessThan(1e-6);
        }
      }
      // and where it is going is where it was aimed at
      expect(Math.hypot(aim.x - shot.pos.x, aim.z - shot.pos.z), type).toBeLessThan(6);
      await takeDown();
    }
  });
});
