// The living chessboard as it is drawn: thirty-two people on their squares, dressed as what they are, who do what the board has
// them do, and are gone with the gardens.
import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOARD_AT, living } from '@/game/chess/board';
import { DRESSES } from '@/game/chess/people';
import { middleOf } from '@/game/chess/squares';
import { worldEnv } from '@/game/env';
import { figureTurn } from '@/game/facing';
import { playerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import { SADDLE_Y } from '@/lib/horses';
import { mountScene, type Mounted } from '@/testing/scene';
import Chessmen from './Chessmen';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../world/RiggedProp', () => ({ default: ({ assetId, gaitSpeed }: { assetId: string; gaitSpeed: number }) => createElement('object3D', { name: assetId, userData: { gaitSpeed } }) }));
vi.mock('@/lib/rig/moulds', async () => (await import('@/testing/scene')).moulds);

let mounted: Mounted;
const named = (name: string) => mounted.scene.getObjectByName(name)!;
/** the figure of a man of the match */
const figureOf = (who: string) => { let found: THREE.Object3D | null = null; named(who).traverse((o) => { if (o.userData.clip) found = o; }); return found! as THREE.Object3D; };
const where = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

beforeEach(async () => {
  Object.assign(worldEnv, { night: 0, rain: 0 });
  Object.assign(playerState, { x: BOARD_AT.x, z: BOARD_AT.z + 30 });
  mounted = await mountScene(createElement(Chessmen, { position: [10, 0, -5] }));
  await mounted.frames(2);
});
afterEach(async () => {
  await mounted.unmount();
  worldEnv.night = 0;
  useAppStore.getState().updateSettings({ graphicsQuality: 'balanced' });
});

describe('the living chessboard', () => {
  it('is there with the gardens and gone with them', async () => {
    const { board } = living, close = vi.spyOn(board!, 'close');
    expect(board!.actors.map(({ who }) => named(who))).not.toContain(undefined);
    await mounted.unmount();
    expect(living.board).toBeNull();
    expect(close).toHaveBeenCalled();
  });

  it('shows each of them where they stand and looking ahead, as what they are now: on a horse, in a tower, asleep', async () => {
    const board = living.board!, pawn = board.actor('white a2'), rider = board.actor('black g8'), tower = board.actor('white h1');
    await mounted.change(() => {
      Object.assign(pawn, { ...middleOf('a8'), yaw: 0, up: 0, dress: DRESSES.white.queen });
      Object.assign(rider, { ...middleOf('f6'), going: 3 });
    });
    await mounted.frames(2);
    const at = where(named('white a2'));
    expect([at.x, at.z]).toEqual([10 + middleOf('a8').x, -5 + middleOf('a8').z].map((v) => expect.closeTo(v, 5)));
    expect(named('white a2').rotation.y).toBeCloseTo(figureTurn(pawn.yaw), 5);
    expect(figureOf('white a2').name).toBe('the white queen');
    const horse = named('black g8').getObjectByName('l7339231')!;
    expect(horse.userData.gaitSpeed).toBe(rider.going);
    expect(where(figureOf('black g8')).y - where(horse).y).toBeCloseTo(SADDLE_Y, 5);
    let bricks = 0;
    named('white h1').traverse((o) => { if (o instanceof THREE.Mesh) bricks++; });
    expect(bricks).toBeGreaterThan(0);
    expect(tower.dress.tower).toBe(true);
    await mounted.change(() => { pawn.asleep = true; });
    await mounted.frames(2);
    expect(figureOf('white a2').userData.stance).toMatchObject({ head: expect.any(Array) });
  });

  it('has them leave the ground, rear and totter', async () => {
    const rider = living.board!.actor('white b1');
    await mounted.change(() => { Object.assign(rider, { up: 2, back: 0.4 }); });
    await mounted.frames(1);
    expect(named('white b1').position.y).toBeCloseTo(rider.floor + 2, 1);
    // nose up: its front (the figure's +z) is higher than its tail
    const nose = figureOf('white b1').localToWorld(new THREE.Vector3(0, 0, 1)), tail = figureOf('white b1').localToWorld(new THREE.Vector3(0, 0, -1));
    expect(nose.y).toBeGreaterThan(tail.y + 0.5);
  });

  it('shows an arrow or a bolt in the air, tip first, and none when it has landed', async () => {
    const { shots } = living.board!, shaft = () => named('the living chessboard').children.at(-1)!;
    expect(shaft().visible).toBe(false);
    for (const kind of ['arrow', 'bolt'] as const) {
      shots.push({ kind, from: { x: 0, y: 1, z: 0 }, to: { x: 20, y: 1, z: 0 }, gone: 0 });
      await mounted.frames(3);
      expect(shaft().visible).toBe(true);
      expect(shaft().getObjectByName(kind)).toBeDefined();
      expect(shaft().position.x).toBeGreaterThan(0.5);
      expect(shaft().position.x).toBeLessThan(20);
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(shaft().quaternion).x).toBeCloseTo(1, 5);
      await mounted.frames(40);
      expect(shots).toHaveLength(0);
      expect(shaft().visible).toBe(false);
    }
  });

  it('is not drawn for who is too far off to see it, and sooner where the computer is to be spared', async () => {
    const shown = async (far: number) => { playerState.z = BOARD_AT.z + far; await mounted.frames(1); return living.board!.actors.filter(({ who }) => named(who).visible).length; };
    expect(await shown(100)).toBe(32);
    expect(await shown(200)).toBe(0);
    await mounted.change(() => useAppStore.getState().updateSettings({ graphicsQuality: 'performance' }));
    expect(await shown(100)).toBe(0);
    expect(await shown(30)).toBe(32);
  });

  it('draws whoever only stands there as one shape from afar, and as they are when they move, sleep otherwise or one comes near', async () => {
    const one = named('white h1').getObjectByName('one shape') as THREE.Mesh, a = living.board!.actor('white h1');
    const isOne = () => [one.visible, one.parent!.children.find((o) => o !== one)!.visible];
    playerState.z = BOARD_AT.z + 90;
    await mounted.frames(1);
    expect(isOne()).toEqual([false, true]);
    await mounted.frames(150, 1 / 60);
    expect(isOne()).toEqual([true, false]);
    const shape = one.geometry, gone = vi.spyOn(shape, 'dispose');
    expect(shape.getAttribute('position').count).toBeGreaterThan(0);
    a.going = 1;
    await mounted.frames(1);
    expect(isOne()).toEqual([false, true]);
    a.going = 0;
    await mounted.frames(1);
    expect(isOne()).toEqual([true, false]);
    a.asleep = true;
    await mounted.frames(150, 1 / 60);
    expect(isOne()).toEqual([true, false]);
    expect(one.geometry).not.toBe(shape);
    expect(gone).toHaveBeenCalled();
    playerState.z = BOARD_AT.z + 30;
    await mounted.frames(1);
    expect(isOne()).toEqual([false, true]);
  });
});
