// The camp before a stronghold that is besieged, as it is drawn: whoever is hired for its engines, and what stands about.
// (What they do there is game/besiege.test.ts's.)
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
/** (looked at every frame, where the page asks its window for them) */
vi.mock('@/components/hud/useRafPoll', async () => {
  const { useFrame } = await import('@react-three/fiber');
  return { useRafPoll: (_: number, look: () => void) => useFrame(look) };
});

import { leaveEngine, manEngine } from '@/game/crew';
import { BUILDABLES, BUILDABLE_BY_ID, placedAt } from '@/game/data/buildables';
import { engineOf } from '@/game/data/engines';
import { halvesOf, turnToLook } from '@/game/data/fronts';
import { HIDEOUT_AT } from '@/game/data/hideouts';
import { bring, engineAt, spotAhead } from '@/game/engines';
import { siegeState, trainEngine } from '@/game/siegeCamp';
import { campPlaces, campSpot } from '@/game/strongholdSiege';
import { strongholdSite } from '@/game/strongholds';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { CharacterConfig, PlacedBuilding } from '@/game/types';
import { modelName } from '@/lib/modelName';
import { ON_A_SEAT, UNDER_THE_SEAT } from '@/lib/rig/stances';
import { mountScene, type Mounted } from '@/testing/scene';
import SiegeCamp from './SiegeCamp';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const BAND = HIDEOUT_AT['template-06'], HERE = BAND.destination;
/** which way the gate is from where the engines of these tests stand */
const TO_THE_GATE = 0.7, AHEAD = [-Math.sin(TO_THE_GATE), -Math.cos(TO_THE_GATE)];
/** every engine that somebody can be hired for */
const HIRED_FOR = BUILDABLES.filter(({ id }) => trainEngine(id) && engineOf(id)).map(({ id }) => id);
const camp = campSpot(strongholdSite(BAND, 4), () => BAND.groundY, () => true)!, places = campPlaces(strongholdSite(BAND, 4), camp);

let mounted: Mounted;
/** the camp stands, and with it an engine of each of these types that looks at the gate; somebody is hired for each */
async function besiege(types: readonly string[], hired = types) {
  const copies = types.map((type, i): PlacedBuilding => ({
    id: `copy-${i}`, type, world: HERE, siegeOf: HERE, gift: true, built: 1,
    ...placedAt(type, { x: BAND.x + i * 20, y: BAND.groundY, z: BAND.z, turn: turnToLook(type, TO_THE_GATE) }),
  }));
  siegeState.on = {
    destination: HERE, stage: 'camp', camp, ...places, crews: copies.filter(({ type }) => hired.includes(type)).map(({ id }) => id), sally: { spawnTimer: 40 },
  };
  useGameStore.setState({ destination: HERE, buildings: copies });
  mounted = await mountScene(createElement(SiegeCamp));
  await mounted.frames(1);
  return copies;
}
/** those who have been hired, in the order of their engines */
function men() {
  const all: THREE.Object3D[] = [];
  mounted.scene.updateMatrixWorld(true);
  mounted.scene.traverse((o) => { if (o.name === 'Mercenary') all.push(o); });
  return all.sort((a, b) => a.matrixWorld.elements[12] - b.matrixWorld.elements[12]);
}
const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
/** how far ahead of `from` and to its left somebody is who is at `p` (toward the gate is ahead) */
const seenFrom = (from: { x: number; z: number }, p: THREE.Vector3) => {
  const dx = p.x - from.x, dz = p.z - from.z, [ax, az] = AHEAD;
  return { ahead: dx * ax + dz * az, left: dx * az - dz * ax };
};

beforeEach(() => { useGameStore.getState().newGame(HERO); });
afterEach(async () => {
  await mounted.unmount();
  runSessionResetHooks();
  leaveEngine();
  useGameStore.setState({ destination: null, buildings: [] });
});

describe('who is hired for an engine', () => {
  it('is at the place of its crew, or behind an engine that has none; they look at the gate', async () => {
    expect(HIRED_FOR.length).toBeGreaterThan(8);
    await besiege(HIRED_FOR);
    expect(men()).toHaveLength(HIRED_FOR.length);
    men().forEach((man, i) => {
      const type = HIRED_FOR[i], { crew, throwers: [{ pivot, rest }] } = engineOf(type)!, { along } = halvesOf(type);
      const { ahead, left } = seenFrom({ x: BAND.x + i * 20, z: BAND.z }, at(man)), up = at(man).y - BAND.groundY;
      if (crew) {
        const { seated, onTurret, at: place } = crew, from = onTurret ? pivot : { ahead: 0, left: 0 };
        if (onTurret) expect(rest, type).toBe(0);
        expect([ahead, left, up], type).toEqual([
          expect.closeTo(from.ahead + place.ahead), expect.closeTo(from.left + place.left), expect.closeTo(place.up - (seated ? UNDER_THE_SEAT : 0)),
        ]);
        expect(man.userData.stance, type).toBe(seated ? ON_A_SEAT : null);
      } else {
        expect([ahead, left, up], type).toEqual([expect.closeTo(-along - 0.5), expect.closeTo(0), expect.closeTo(0)]);
        expect(man.userData.stance, type).toBeNull();
      }
      const face = new THREE.Vector3(0, 0, 1).transformDirection(man.matrixWorld);
      expect([face.x, face.y, face.z], type).toEqual([expect.closeTo(AHEAD[0]), expect.closeTo(0), expect.closeTo(AHEAD[1])]);
    });
  });

  it('goes round with an engine, or a turret, that takes its crew along; under a turret that does not they stay where they are', async () => {
    const types = ['oc4801', 'oc6032b2', 'oc6098b1'], copies = await besiege(types), before = men().map(at);
    for (const copy of copies) {
      const engine = engineAt(copy);
      bring(engine, spotAhead(engine, engine.stands + 1), Infinity, 1);
    }
    await mounted.frames(1);
    const now = men().map(at);
    expect(now.map((p, i) => p.distanceTo(before[i]) > 0.5)).toEqual([true, true, false]);
    now.forEach((p, i) => { expect(p.y, types[i]).toBeCloseTo(before[i].y); });
    expect(now[2].distanceTo(before[2])).toBeCloseTo(0);
  });

  it('nobody is at an engine that nobody was hired for, nor at the one the player works, nor once the gate is down', async () => {
    const [, mine] = await besiege(['oc6032b2', 'oc4801', 'oc1289'], ['oc6032b2', 'oc4801']), all = men().map(at);
    expect(all).toHaveLength(2);
    manEngine(mine.id, { x: 0, y: 0, z: 0, grounded: true });
    await mounted.frames(1);
    expect(men().map(at)).toEqual([all[0]]);
    leaveEngine();
    await mounted.frames(1);
    expect(men()).toHaveLength(2);
    siegeState.on!.crews = [];
    await mounted.frames(1);
    expect(men()).toHaveLength(0);
  });
});

describe('what stands about', () => {
  it('the tent is where somebody can be hired, and the banner where the camp is struck', async () => {
    await besiege([]);
    mounted.scene.updateMatrixWorld(true);
    /** the middles of all that is drawn, by its shape */
    const middles = (type: string) => {
      const all: THREE.Vector3[] = [];
      mounted.scene.traverse((o) => { if ((o as THREE.Mesh).geometry?.type === type) all.push(at(o)); });
      return all;
    };
    const [canvas] = middles('ExtrudeGeometry'), { tent, banner } = places;
    expect([canvas.x, canvas.y, canvas.z]).toEqual([expect.closeTo(tent.x), expect.closeTo(tent.y), expect.closeTo(tent.z)]);
    expect(middles('CylinderGeometry').some((pole) => Math.hypot(pole.x - banner.x, pole.z - banner.z) < 0.01)).toBe(true);
  });

  it('a pile of what the Stone Thrower throws: two rows of six, each of the upper ones on two others', async () => {
    await besiege([]);
    const name = `stone ${modelName(BUILDABLE_BY_ID['oc6096-3'].model!)}`, stones: THREE.Vector3[] = [];
    mounted.scene.updateMatrixWorld(true);
    mounted.scene.traverse((o) => { if (o.name.startsWith('stone')) stones.push(at(o)); });
    expect(stones, name).toHaveLength(12);
    const lowest = Math.min(...stones.map(({ y }) => y));
    expect(lowest - camp.y).toBeCloseTo(0.2); // (half as high as one is thick)
    for (const stone of stones) {
      const below = stones.filter((other) => other.y < stone.y - 0.01 && other.distanceTo(stone) < 0.401);
      expect(below).toHaveLength(stone.y > lowest + 0.01 ? 2 : 0);
      for (const other of stones) if (other !== stone) expect(other.distanceTo(stone)).toBeGreaterThan(0.399);
    }
  });
});
