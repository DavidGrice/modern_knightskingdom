// A siege engine as it is drawn, whoever works it: what of it turns, what swings, and when there is something on it. (That
// its load lies where the rules have it, and flies off from there, is EngineShots.test.ts's.)
import { createElement, Fragment } from 'react';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

import { gameClock } from '@/game/clock';
import { BUILDABLES } from '@/game/data/buildables';
import { engineOf } from '@/game/data/engines';
import { turnToLook } from '@/game/data/fronts';
import { bring, loose, newEngine, spotAhead, swungBy, type EngineAtWork } from '@/game/engines';
import { groupOf } from '@/lib/movingParts';
import { wrapAngle } from '@/lib/math';
import { mountScene, type Mounted } from '@/testing/scene';
import Engine, { SetUpEngine } from './Engine';

const ENGINES = BUILDABLES.map(({ id }) => id).filter(engineOf);
const HERE = { x: 12, y: 3, z: -7 };
const DT = 1 / 60;
let mounted: Mounted;
afterEach(async () => { await mounted.unmount(); });
const frame = async (dt = DT) => { gameClock.advance(dt); await mounted.frames(1, dt); };

/** the `nth` engine in the scene, and what of it the `i`th of its throwers is */
const drawn = (nth = 0) => mounted.scene.children[nth];
function thrower(type: string, i = 0, nth = 0) {
  const { turns, arm, load } = engineOf(type)!.throwers[i].parts, on = drawn(nth);
  return { turns: turns && groupOf(on, turns)!, arm: arm && groupOf(on, arm)!, load: groupOf(on, load)! };
}
/** how far a thing is turned in the world, about the vertical (rotation.y): a part of the model lies in a file that is
 *  upside down, and stands upright as that does */
function turnOf(thing: THREE.Object3D): number {
  thing.updateWorldMatrix(true, false);
  const way = new THREE.Vector3(1, 0, 0).transformDirection(thing.matrixWorld);
  return Math.atan2(-way.z, way.x);
}
const near = (turn: number, to: number, what: string) => expect(Math.abs(wrapAngle(turn - to)), what).toBeLessThan(1e-6);

describe('a siege engine that somebody works', () => {
  it.each(ENGINES)('%s: turns as a whole if it rolls, and else only what turns on it; and that points where it is aimed', async (type) => {
    const e = newEngine(type, HERE, 0.8, 1.25), { rolls, throwers } = engineOf(type)!, seen = new Set<string>();
    mounted = await mountScene(createElement(SetUpEngine, { engine: e }));
    expect([drawn().position.toArray(), drawn().scale.toArray()]).toEqual([[12, 3, -7], [1.25, 1.25, 1.25]]);
    for (const look of [0.8, 2.6, -1.9, 0.2]) {
      for (let i = 0; i < 6; i++) {
        bring(e, spotAhead(e, look), 1.5, 0.1);
        await frame(0.1);
        near(turnOf(drawn()), turnToLook(type, e.yaw), 'the engine');
        throwers.forEach(({ rest }, nth) => {
          const { turns, load } = thrower(type, nth);
          near(turnOf(turns ?? load), turnToLook(type, e.yaw + e.ways[nth] - rest), `what throws, ${nth}`);
          if (Math.abs(e.ways[nth] - rest) > 0.1) seen.add('its bows');
        });
        if (Math.abs(e.yaw - 0.8) > 0.1) seen.add('all of it');
      }
    }
    expect([...seen].sort()).toEqual([...(rolls ? ['all of it'] : []), ...(throwers[0].turns ? ['its bows'] : [])]);
  });

  it.each(ENGINES)('%s: its load goes up with its arm, is gone once it has flown, and there is another on it when that is back', async (type) => {
    const e = newEngine(type, HERE, 0), { throwers } = engineOf(type)!;
    mounted = await mountScene(createElement(SetUpEngine, { engine: e }));
    for (let nth = 0; nth < throwers.length; nth++) {
      const { arm, load } = thrower(type, nth), { wait } = loose(e), top = new THREE.Vector3(), up: number[] = [], told: string[] = [];
      for (let t = 0; t < 1.3; t += DT) {
        await frame();
        // it is swung by what the rules say, about its axle and nothing else
        const swung = arm ? 2 * Math.acos(Math.min(1, arm.quaternion.w)) : 0;
        expect(swung).toBeCloseTo(swungBy(e, nth), 6);
        const has = load.visible;
        if (told.at(-1) !== `${has}`) told.push(`${has}`);
        if (has && t < wait) up.push(load.getWorldPosition(top).y);
      }
      expect(told, `${nth}`).toEqual(arm ? ['true', 'false', 'true'] : ['false', 'true']);
      if (arm) expect(up.at(-1)! - up[0], `${nth}`).toBeGreaterThan(0.15);
    }
  });

  it('is none of the others of its kind: they stand as they did', async () => {
    for (const type of ['oc6096-4', 'oc6098b1', 'oc4801']) {
      const at = [newEngine(type, HERE, 0.5), newEngine(type, { ...HERE, x: 40 }, 0.5)];
      mounted = await mountScene(createElement(Fragment, null, ...at.map((engine, key) => createElement(SetUpEngine, { key, engine }))));
      bring(at[0], spotAhead(at[0], 2), 9, 1);
      await frame(loose(at[0]).wait + 0.1);
      const [one, other] = [0, 1].map((nth) => thrower(type, 0, nth));
      expect([one.load.visible, other.load.visible], type).toEqual([false, true]);
      near(turnOf(other.turns ?? drawn(1)), turnToLook(type, 0.5), type);
      expect(Math.abs(wrapAngle(turnOf(one.turns ?? drawn(0)) - turnToLook(type, 0.5))), type).toBeGreaterThan(1);
      if (other.arm) expect(other.arm.quaternion.w, type).toBe(1);
      await mounted.unmount();
    }
    mounted = await mountScene(null);
  });
});

describe('a siege engine that nobody works', () => {
  it('stands as its model does, turned as it was placed; left by whoever worked it, it is put back so, and then let be', async () => {
    for (const type of ENGINES) {
      let e: EngineAtWork | undefined;
      mounted = await mountScene(createElement(Engine, { type, work: () => e, position: [1, 2, 3], yaw: 0.7 }));
      const asItStands = () => {
        near(turnOf(drawn()), 0.7, type);
        engineOf(type)!.throwers.forEach((_, i) => {
          const { turns, arm, load } = thrower(type, i);
          near(turnOf(turns ?? load), 0.7, type);
          expect([load.visible, arm?.quaternion.w ?? 1], type).toEqual([true, 1]);
        });
      };
      await frame();
      asItStands();
      e = newEngine(type, HERE, 0.2);
      bring(e, spotAhead(e, 2.4), 9, 1);
      await frame(loose(e).wait + 0.1);
      const { turns, load } = thrower(type);
      expect([load.visible, Math.abs(wrapAngle(turnOf(turns ?? load) - 0.7)) > 1], type).toEqual([false, true]);
      e = undefined;
      await frame();
      asItStands();
      // (it costs nothing, frame after frame: nobody writes what is there already)
      drawn().rotation.y = 9;
      await frame();
      expect(drawn().rotation.y, type).toBe(9);
      await mounted.unmount();
    }
    mounted = await mountScene(null);
  });
});
