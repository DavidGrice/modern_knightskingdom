// What stands and moves at Challenge Ground IV, as it is drawn: Cedric's attack tower as it rolls, is brought down and
// is gone; Richard's soldiers on the march; his engines on the road. (The rules of it are game/campaign4.test.ts's.)
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seen = vi.hoisted(() => ({ rolled: undefined as (() => number) | undefined }));
vi.mock('../world/RiggedProp', async () => {
  const { createElement } = await import('react');
  return {
    default: ({ assetId, rolled }: { assetId: string; rolled?: () => number }) => {
      seen.rolled = rolled;
      return createElement('object3D', { name: assetId });
    },
  };
});
vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../character/LoadoutGear', () => ({ default: () => null }));

import { towerState, clearTower, columnState, strikeTower } from '@/game/campaignSiege';
import { gameClock } from '@/game/clock';
import { BUILDABLE_BY_ID, heightOf } from '@/game/data/buildables';
import { CAMPAIGN, CAMPAIGN_BEATS } from '@/game/data/campaign';
import { frontOf, halvesOf } from '@/game/data/fronts';
import { PLATE_TOP } from '@/game/challengeGrounds/plan';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { mountGround, unmountGround } from '@/game/ground';
import { WRECK_SECONDS } from '@/game/raiderProps';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig } from '@/game/types';
import { audio } from '@/lib/audio';
import { standUpright } from '@/lib/obj/standUpright';
import { hasFile, loadGlb } from '@/testing/assets';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import CampaignSiege from './CampaignSiege';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const IV = 'challenge-4', O = WORLD_DESTINATION_BY_ID[IV].origin, ROAD = PLATE_TOP, DT = 1 / 20;
const { tower: SPEC, column: COLUMN, engines: ENGINES } = CAMPAIGN[IV], TOWER = SPEC!.type, BOMB = '/assets/props/lab/l248901.glb';
const { along, across } = halvesOf(TOWER), HIGH = heightOf(TOWER);

let mounted: Mounted;
/** the seconds at which its bomb has ticked */
let ticks: number[], now: number;
async function pass(seconds: number, each: () => void = () => {}) {
  for (const until = now + seconds; now < until - DT / 2;) {
    now += DT;
    gameClock.advance(DT);
    await mounted.frames(1, DT);
    each();
  }
}
/** the ground at the player's challenge, as far as they have come in it; the scene, drawn once */
async function visit(beat: number, destination = IV) {
  useGameStore.setState({ destination, campaign: { [IV]: beat } });
  mounted = await mountScene(createElement(CampaignSiege));
  await mounted.frames(1, 0);
}
function drawn(name: string): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  mounted.scene.updateMatrixWorld(true);
  mounted.scene.traverseVisible((o) => { if (o.name === name) all.push(o); });
  return all;
}
/** a place on the tower (`ahead` of its middle, `left`, `up`: metres) as it is drawn, in the world */
function onTower(ahead: number, left: number, up: number): THREE.Vector3 {
  const front = frontOf(TOWER), sin = Math.sin(front), cos = Math.cos(front);
  return drawn(TOWER)[0].localToWorld(new THREE.Vector3(sin * ahead + cos * left, up, cos * ahead - sin * left));
}
/** the corners of the box it fills, those on its left first; the four of its foot before those of its top */
const corners = () => [-1, 1].flatMap((side) => [0, HIGH].flatMap((up) => [-1, 1].map((end) => onTower(end * along, -side * across, up))));

beforeEach(() => {
  [ticks, now] = [[], 0];
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  vi.spyOn(audio, 'playAt').mockImplementation(((name: string) => { if (name === 'ticking_bomb') ticks.push(now); return null; }) as never);
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ notify: () => {}, nodes: [], buildings: [] } as never);
  mountGround(IV, plate(O.x, ROAD, O.z, 200));
});
afterEach(async () => {
  await mounted.unmount();
  unmountGround();
  clearTower();
  columnState.marched = -1;
  useGameStore.setState({ destination: null, campaign: {}, buildings: [] });
  vi.restoreAllMocks();
});

describe("Cedric's attack tower", () => {
  const length = Math.hypot(SPEC!.to.x - SPEC!.from.x, SPEC!.to.z - SPEC!.from.z);

  it('rolls up its stretch of the road and back, its ram toward the castle all the while, on wheels that turn as it goes', async () => {
    await visit(0);
    const been: number[] = [];
    await pass((2.2 * length) / SPEC!.speed, () => {
      const foot = onTower(0, 0, 0), head = onTower(1, 0, 0).sub(foot);
      expect([foot.x, foot.y]).toEqual([expect.closeTo(O.x + SPEC!.from.x), expect.closeTo(ROAD)]);
      expect([head.x, head.y, head.z]).toEqual([expect.closeTo(0), expect.closeTo(0), expect.closeTo(1)]); // (south, to the castle)
      const rolled = foot.z - (O.z + SPEC!.from.z);
      expect(seen.rolled!()).toBeCloseTo(rolled);
      been.push(rolled);
    });
    expect(Math.max(...been)).toBeGreaterThan(length - 0.1);
    expect(Math.min(...been.slice(been.indexOf(Math.max(...been))))).toBeLessThan(0.1);
    expect(ticks[0]).toBe(0);
    expect(ticks.slice(1).every((t, i) => Math.abs(t - ticks[i] - 1.6) < DT + 1e-6)).toBe(true);
  });

  it('brought down, it tips over the edge of its foot onto its side, lies there a while and is gone', async () => {
    await visit(0);
    await pass(4);
    const stood = corners(), { x, y, z } = towerState;
    expect(strikeTower(TOWER, x, y + 2, z, IV, 1, 1000)).toBe('down');
    const tall: number[] = [], heard = ticks.length;
    await pass(WRECK_SECONDS - 2 * DT, () => {
      const at = corners(), ys = at.map((p) => p.y);
      for (const i of [0, 1]) expect(at[i].distanceTo(stood[i])).toBeCloseTo(0, 6); // (the edge it goes over)
      expect(Math.min(...ys)).toBeGreaterThan(ROAD - 1e-6);
      tall.push(Math.max(...ys) - ROAD);
    });
    expect(ticks).toHaveLength(heard);
    expect(tall[0]).toBeGreaterThan(HIGH - 1);
    expect(tall.at(-1)).toBeLessThan(2 * across + 1);
    expect(tall.slice(20).every((h) => h === tall.at(-1))).toBe(true); // (it has come to lie within a second)
    await pass(3 * DT);
    expect(drawn(TOWER)).toHaveLength(0);
  });

  it('is not there once it has been brought down for Richard, nor anywhere else', async () => {
    const down = CAMPAIGN_BEATS[IV].findIndex((b) => 'wait' in b && 'down' in b.wait);
    await visit(down);
    expect(drawn(TOWER)).toHaveLength(1);
    await mounted.change(() => useGameStore.setState({ campaign: { [IV]: down + 1 } }));
    await pass(2 * DT);
    expect(drawn(TOWER)).toHaveLength(0);
    await mounted.change(() => useGameStore.setState({ campaign: { [IV]: 0 }, destination: null }));
    await pass(2 * DT);
    expect(drawn(TOWER)).toHaveLength(0);
  });

  it('has its bomb aboard, behind the middle of it and between its sides', async () => {
    await visit(0);
    const bomb = drawn(TOWER)[0].worldToLocal(drawn(BOMB)[0].getWorldPosition(new THREE.Vector3()));
    const front = new THREE.Vector3(Math.sin(frontOf(TOWER)), 0, Math.cos(frontOf(TOWER)));
    expect(bomb.dot(front)).toBeLessThan(-along / 2);
    expect(bomb.dot(front)).toBeGreaterThan(-along);
    expect(bomb.clone().cross(front).y).toBeCloseTo(0);
    expect(bomb.y).toBeGreaterThan(1);
  });

  const { model, made } = BUILDABLE_BY_ID[TOWER];
  it.skipIf(!hasFile(model!))('has it on a floor of its own (this machine only)', async () => {
    await visit(0);
    const bomb = drawn(TOWER)[0].worldToLocal(drawn(BOMB)[0].getWorldPosition(new THREE.Vector3()));
    const stood = new THREE.Group().add(standUpright(TOWER, await loadGlb(model!), made!.unit));
    stood.updateMatrixWorld(true);
    const [floor] = new THREE.Raycaster(bomb.clone().setY(bomb.y + 0.3), new THREE.Vector3(0, -1, 0)).intersectObject(stood);
    expect(floor.point.y).toBeCloseTo(bomb.y, 1);
  });
});

describe('Richard at the challenge', () => {
  it('his engines are stood on the road under each, once there is a road there', async () => {
    unmountGround();
    await visit(0);
    expect(useGameStore.getState().buildings).toEqual([]);
    mountGround(IV, plate(O.x, ROAD, O.z, 200));
    await pass(2 * DT);
    expect(useGameStore.getState().buildings).toEqual(ENGINES!.map(({ type, x, z, rot }) => (
      expect.objectContaining({ type, x: O.x + x, z: O.z + z, y: expect.closeTo(ROAD), rot, world: IV })
    )));
  });

  it('his engines are off the road once the challenge is over and the player has gone some way', async () => {
    await visit(0);
    await pass(2 * DT);
    const many = () => useGameStore.getState().buildings.length;
    Object.assign(playerState, { x: O.x + ENGINES![0].x, z: O.z + ENGINES![0].z + 4 });
    await mounted.change(() => useGameStore.setState({ campaign: { [IV]: CAMPAIGN_BEATS[IV].length } }));
    await pass(2 * DT);
    expect(many()).toBe(ENGINES!.length);
    playerState.z -= 90;
    await pass(2 * DT);
    expect(many()).toBe(0);
  });

  it('his soldiers march up the road in file, each on the ground and looking where they go, and halt', async () => {
    await visit(0);
    expect(drawn('Soldier')).toHaveLength(0);
    await mounted.change(() => useGameStore.setState({ campaign: { [IV]: CAMPAIGN_BEATS[IV].length } }));
    await pass(2);
    const { from, to, count, spacing, speed } = COLUMN!, far = Math.hypot(to.x - from.x, to.z - from.z);
    const way = new THREE.Vector3(to.x - from.x, 0, to.z - from.z).divideScalar(far), start = new THREE.Vector3(O.x + from.x, ROAD, O.z + from.z);
    /** how far up the road each is */
    const file = () => drawn('Soldier').map((o) => {
      const at = o.getWorldPosition(new THREE.Vector3()).sub(start), face = new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld);
      expect([at.y, face.dot(way)]).toEqual([expect.closeTo(0), expect.closeTo(1)]);
      return at.dot(way);
    });
    const marched = file();
    expect(marched).toHaveLength(count);
    expect(marched[0]).toBeGreaterThan(speed);
    expect(marched[0]).toBeLessThanOrEqual(2 * speed + 1e-6);
    await pass((far + 1) / speed);
    expect(file()).toEqual(Array.from({ length: count }, (_, i) => expect.closeTo(far - i * spacing)));
  });
});
