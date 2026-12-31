// What the player does in the game's own world as their fingers hold and tap: in each of the three layouts, from the fingers to
// the step, the blow and the tree that is felled.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement as h, Fragment } from 'react';
import * as THREE from 'three';
import { combatState, useEnemyStore } from '@/game/combat';
import { fishingState } from '@/game/fishing';
import { found } from '@/game/interaction/found';
import { groundYIn } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { useAppStore } from '@/game/store/appStore';
import { useGameStore } from '@/game/store/gameStore';
import { standingSolids } from '@/game/solids';
import type { TouchLayout } from '@/game/touch/layouts';
import { hold, letGo, resetTouchState, touchState } from '@/game/touchInput';
import { wrapAngle } from '@/lib/math';
import { foe } from '@/testing/foes';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin, game } from '@/testing/session';
import CombatController from '../../combat/CombatController';
import WorldTicker from '../../world/WorldTicker';
import PlayerController from '../PlayerController';
import { yawTo } from './foes';
import { dropGuide } from './guide';
import { mainDoes } from './main';

vi.mock('@/lib/audio', () => ({ audio: { play() {}, playAt() {}, setLoop() {}, stopVoice() {}, panOf: () => 0 } }));

const settings = useAppStore.getState().settings, page = { addEventListener() {}, removeEventListener() {} };
beforeAll(() => { vi.stubGlobal('navigator', { getGamepads: () => [] }); vi.stubGlobal('window', page); vi.stubGlobal('document', { ...page, hasFocus: () => false }); });
afterAll(() => { vi.unstubAllGlobals(); });

/** an open field, and which way they look */
const FIELD = { x: 10, y: 0, z: 60, yaw: 0, pitch: 0 }, FRAME = 1 / 60, SIZE = { clientWidth: 1280, clientHeight: 720 };
let world: Mounted;
async function play(touchLayout: TouchLayout, at: Partial<typeof FIELD> = {}) {
  useAppStore.setState({ settings: { ...settings, touchLayout, inputMode: 'touch' } });
  Object.assign(playerState, FIELD, at);
  touchState.active = true;
  world = await mountScene(h(Fragment, null, h(PlayerController), h(CombatController), h(WorldTicker)));
  Object.assign(world.canvas, SIZE);
  await world.frames(2, FRAME);
}
const seconds = (s: number) => world.frames(Math.round(s / FRAME), FRAME);
/** a finger taps a spot of the world, where that is on the screen */
async function tap(x: number, y: number, z: number) {
  world.camera.updateMatrixWorld();
  const at = new THREE.Vector3(x, y, z).project(world.camera);
  expect([Math.abs(at.x) < 1, Math.abs(at.y) < 1, at.z < 1], 'it is on the screen').toEqual([true, true, true]);
  touchState.tap = { x: ((at.x + 1) * SIZE.clientWidth) / 2, y: ((1 - at.y) * SIZE.clientHeight) / 2 };
  await world.frames(1, FRAME);
}
const from = (x: number, z: number) => Math.hypot(playerState.x - x, playerState.z - z), looksAt = (x: number, z: number) => Math.abs(wrapAngle(yawTo(x, z) - playerState.yaw));
/** one who stands where he is put, and does nothing about it */
const stands = (x: number, z: number, hp = 500) => Object.assign(foe(x, z), { hp, maxHp: hp });

beforeEach(() => {
  begin({ cameraMode: 'third', nodes: [], inventory: { sword: 1 } });
  useEnemyStore.getState().clear();
  resetTouchState();
  dropGuide();
  Object.assign(combatState, { hp: 10, maxHp: 10, stamina: 100, weapon: 'melee', meleeWeapon: 'sword', blocking: false, aiming: false, dodgeQueued: false, dodgeUntil: 0, dodgeReadyAt: 0, lmbDown: false, drawStart: 0 });
});
afterEach(async () => {
  await world.unmount();
  useEnemyStore.getState().clear();
  resetTouchState();
  touchState.active = false;
  useAppStore.setState({ settings });
});

describe('the stick', () => {
  const gone = async (moveX: number, moveY: number, more: object = {}) => {
    Object.assign(touchState, { moveX, moveY, rested: 0, ...more });
    const { x, z } = playerState;
    await world.frames(30, FRAME);
    return { x: playerState.x - x, z: playerState.z - z };
  };

  it('goes every way, at the pace it is pushed, and runs past its edge', async () => {
    await play('two');
    const whole = await gone(0, -1), half = await gone(0, -0.5), aslant = await gone(0.6, -0.8), run = await gone(0, -1, { sprint: true });
    expect(whole.z).toBeCloseTo(-2, 1);
    expect(half.z / whole.z).toBeCloseTo(0.5, 1);
    expect([aslant.x / -aslant.z, Math.hypot(aslant.x, aslant.z)]).toEqual([expect.closeTo(0.75, 2), expect.closeTo(2, 1)]);
    expect(run.z / whole.z).toBeCloseTo(7 / 4, 1);
  });
});

describe('One button', () => {
  it('has the view come round behind whoever walks, but not against a finger that has just turned it', async () => {
    await play('one');
    Object.assign(touchState, { moveX: 1, moveY: 0, rested: 0 });
    await seconds(1);
    expect(playerState.yaw).toBeCloseTo(0, 6);
    await seconds(1);
    expect(playerState.yaw).toBeLessThan(-0.5); // (to the right, where they go)
    Object.assign(touchState, { moveX: 0, moveY: 1 });
    const { yaw } = playerState;
    await seconds(1);
    expect(playerState.yaw).toBeCloseTo(yaw, 6); // (stepping back turns nobody round)
  });

  it('strikes a foe in reach, turned to him: also one who is not before them', async () => {
    await play('one');
    const them = stands(12, 60);
    expect(mainDoes(game())).toMatchObject({ act: 'attack', mark: 'sword', words: 'Strike' });
    hold('main');
    await seconds(0.5);
    expect([them.hp < 500, looksAt(them.mob.x, them.mob.z) < 0.3]).toEqual([true, true]);
  });

  it('works at what is before them for as long as it is held, and does not strike in between', async () => {
    begin({ cameraMode: 'third', inventory: { axe: 1, sword: 1 }, nodes: [{ id: 'oak', kind: 'tree', x: 10, z: 57.5, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null }] });
    await play('one');
    expect(mainDoes(game())).toEqual({ act: 'attack', mark: 'axe', words: 'Chop the tree', foe: false });
    const before = combatState.attackAt;
    hold('main');
    await seconds(6);
    expect([game().nodes[0].respawnAt === null, (game().inventory.wood ?? 0) > 0, combatState.attackAt]).toEqual([false, true, before]);
  });

  it('strikes the air where there is nothing but what can be done all the while', async () => {
    await play('one');
    found.target = { id: 'travel_return', kind: 'travel_return', duration: 0, actionable: true, label: 'Return home', aside: true };
    expect(mainDoes(game())).toMatchObject({ act: 'attack', words: 'Strike' });
    found.target = { id: 'leo', kind: 'npc', duration: 0, actionable: true, label: 'Talk to King Leo' };
    expect(mainDoes(game())).toEqual({ act: 'interact', mark: 'people', words: 'Talk to King Leo', foe: false });
  });

  it('is for the one they have tapped, until he is tapped again or far behind', async () => {
    await play('one');
    const near = stands(10, 58), other = stands(11.3, 58.2);
    await tap(other.mob.x, 1, other.mob.z);
    expect([touchState.picked?.foe, touchState.mark.vis, touchState.mark.foe]).toEqual([other.id, true, true]);
    hold('main');
    await seconds(0.6);
    letGo('main');
    expect([near.hp, other.hp < 500]).toEqual([500, true]);
    await seconds(0.2);
    await tap(other.mob.x, 1, other.mob.z);
    expect(touchState.picked).toBeNull();
    await tap(other.mob.x, 1, other.mob.z);
    playerState.pendingTeleport = { x: 10, z: 90 };
    await world.frames(3, FRAME);
    expect(touchState.picked).toBeNull();
  });

  it('has a guard that is up while it is held, and rolls whoever walks', async () => {
    await play('one');
    hold('guard');
    await world.frames(2, FRAME);
    expect([combatState.blocking, combatState.dodgeUntil]).toEqual([true, 0]);
    letGo('guard');
    await world.frames(4, FRAME);
    expect(combatState.blocking).toBe(false);
    Object.assign(touchState, { moveX: 0, moveY: -1 });
    hold('guard');
    await world.frames(3, FRAME);
    expect(combatState.dodgeUntil).toBeGreaterThan(0);
  });
});

describe('One button, what it is for', () => {
  const oak = { id: 'oak', kind: 'tree' as const, x: 10, z: 57.8, scale: 1, yaw: 0, hitsLeft: 9, respawnAt: null };

  it('strikes the foe beside a tree, and leaves the tree alone', async () => {
    begin({ cameraMode: 'third', inventory: { axe: 1, sword: 1 }, nodes: [oak] });
    await play('one');
    const them = stands(10.9, 58.4);
    hold('main');
    await seconds(0.6);
    expect([them.hp < 500, game().actionProgress, game().nodes[0].hitsLeft]).toEqual([true, null, 9]);
  });

  it('strikes however quick the thumb was, once they have turned to him', async () => {
    await play('one');
    const them = stands(8.2, 60.4);
    hold('main');
    letGo('main');
    await seconds(0.6);
    expect([them.hp < 500, touchState.attack]).toEqual([true, false]);
  });

  it('turns to the thing that was tapped before it does anything', async () => {
    begin({ cameraMode: 'third', inventory: { axe: 1, sword: 1 }, nodes: [oak, { ...oak, id: 'birch', x: 12.2, z: 59 }] });
    await play('one');
    await tap(12.2, 1.5, 59);
    expect(touchState.picked?.what?.id).toBe('birch');
    hold('main');
    await seconds(0.8);
    expect([found.target?.id, (game().actionProgress ?? 0) > 0]).toEqual(['birch', true]);
  });

  it('with a bow in hand still chops the tree before them while somebody is far off, but shoots who is near', async () => {
    begin({ cameraMode: 'third', inventory: { axe: 1, longbow: 1, arrow: 9 }, nodes: [oak] });
    Object.assign(combatState, { weapon: 'ranged', rangedWeapon: 'longbow' });
    await play('one');
    const them = stands(10.4, 40);
    expect(mainDoes(game()).words).toBe('Chop the tree');
    them.mob.z = 54;
    expect(mainDoes(game()).words).toBe('Shoot');
    hold('main');
    await seconds(1.5);
    letGo('main');
    await world.frames(4, FRAME);
    expect(game().inventory.arrow).toBe(8);
  });
});

describe('Two thumbs', () => {
  it('helps with nothing: whoever is not looked at is not struck', async () => {
    await play('two');
    const them = stands(10, 62);
    hold('attack');
    await seconds(0.5);
    expect([them.hp, playerState.yaw]).toEqual([500, 0]);
    touchState.roll = true;
    await world.frames(2, FRAME);
    expect(combatState.dodgeUntil).toBeGreaterThan(0);
  });
});

describe('Tap to go', () => {
  it('goes where was tapped, and stands still there', async () => {
    await play('tap');
    await tap(12, groundYIn(null, 12, 52), 52);
    expect(touchState.mark.vis).toBe(true);
    await seconds(4);
    expect(from(12, 52)).toBeLessThan(0.8);
    expect([touchState.led, touchState.picked]).toEqual([null, null]);
  });

  it('goes round what stands in the way', async () => {
    begin({ cameraMode: 'third', nodes: [{ id: 'oak', kind: 'tree', x: 11.5, z: 56, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null }] });
    expect(standingSolids(null).some(({ x, z }) => x === 11.5 && z === 56)).toBe(true);
    await play('tap', { yaw: 0.5 }); // (looking past it, so that it is not what they tap)
    await tap(13, groundYIn(null, 13, 52), 52);
    expect(touchState.picked?.what).toBeUndefined();
    await seconds(6);
    expect(from(13, 52)).toBeLessThan(0.8);
  });

  it('fells the tree that was tapped, and leaves it at that', async () => {
    begin({ cameraMode: 'third', inventory: { axe: 1 }, nodes: [{ id: 'oak', kind: 'tree', x: 11, z: 52, scale: 1, yaw: 0, hitsLeft: 2, respawnAt: null }] });
    await play('tap');
    await tap(11, groundYIn(null, 11, 52) + 1, 52);
    expect(touchState.picked?.what).toEqual({ id: 'oak', kind: 'tree' });
    await seconds(9);
    expect([game().nodes[0].respawnAt === null, touchState.picked, touchState.interact, touchState.led]).toEqual([false, null, false, null]);
  });

  it('fights whom one has tapped until he is down', async () => {
    await play('tap');
    const them = stands(12, 53, 9);
    await tap(12, 1, 53);
    expect(touchState.picked?.foe).toBe(them.id);
    await seconds(8);
    expect([them.hp <= 0 || !!them.mob.knock, touchState.picked, touchState.attack]).toEqual([true, null, false]);
  });

  it('strikes back at whoever strikes them as they stand there', async () => {
    await play('tap');
    const them = stands(11.5, 59);
    combatState.hp -= 1;
    await seconds(1.5);
    expect(them.hp).toBeLessThan(500);
  });

  it('strikes at nobody because a window has been open, however near he is', async () => {
    await play('tap');
    const them = stands(11.5, 59);
    dropGuide();
    await seconds(1);
    expect([them.hp, touchState.picked]).toEqual([500, null]);
  });

  it('fights beside a tree too, with a blade and with a bow, and leaves the tree alone', async () => {
    for (const weapon of ['melee', 'ranged'] as const) {
      begin({ cameraMode: 'third', inventory: { axe: 1, sword: 1, longbow: 1, arrow: 20 }, nodes: [{ id: 'oak', kind: 'tree', x: 10, z: 57.8, scale: 1, yaw: 0, hitsLeft: 9, respawnAt: null }] });
      Object.assign(combatState, { weapon, rangedWeapon: 'longbow' });
      await play('tap');
      const them = stands(11.4, 57);
      touchState.picked = null;
      await tap(11.4, 1.4, 57);
      expect(touchState.picked).toMatchObject({ foe: them.id });
      await seconds(5);
      expect([weapon, weapon === 'melee' ? them.hp < 500 : game().inventory.arrow! < 20, game().nodes[0].hitsLeft]).toEqual([weapon, true, 9]);
      await world.unmount();
      useEnemyStore.getState().clear();
      dropGuide();
      resetTouchState();
    }
    await play('tap');
  });

  it('opens a door once, and leaves it open', async () => {
    begin({ cameraMode: 'third', nodes: [], buildings: [{ id: 'd1', type: 'gate', x: 10, z: 54, rot: 0, built: 1 }], gateOpen: { d1: false } });
    await play('tap');
    await tap(10, 1.6, 54);
    const kind = touchState.picked?.what?.kind;
    await seconds(8);
    expect([kind, touchState.picked, touchState.interact, game().gateOpen]).toEqual(['gate', null, false, expect.objectContaining({ d1: true })]);
  });

  it('fishes from the edge that is nearest, wherever on the water was tapped', async () => {
    begin({ cameraMode: 'third', inventory: { fishing_rod: 1 }, unlocks: ['fishing'], nodes: [{ id: 'fishspot', kind: 'fishing', x: 52, z: 49, scale: 1, yaw: 0, hitsLeft: 9, respawnAt: null }] });
    await play('tap', { x: 52, z: 56 });
    await tap(52, 0, 43);
    expect(touchState.picked?.what).toEqual({ id: 'fishspot', kind: 'fishing' });
    await seconds(5);
    expect(fishingState.nodeId).toBe('fishspot');
  });

  it('is called off by the keys, and leaves whoever is out of a blade\'s reach on a wall', async () => {
    await play('tap');
    await tap(10, groundYIn(null, 10, 50), 50);
    touchState.steered = true;
    expect(touchState.led).not.toBeNull();
    const pads = vi.spyOn(navigator, 'getGamepads').mockReturnValue([{ axes: [0, 1, 0, 0], buttons: [] }] as never);
    await seconds(0.2);
    pads.mockRestore();
    expect([touchState.led, touchState.picked]).toEqual([null, null]);
    const them = stands(10, 57);
    Object.assign(them.mob, { elevated: true, postY: 5, standY: 5 });
    touchState.picked = null;
    await tap(10, 6, 57);
    await seconds(4);
    expect([touchState.picked, touchState.attack, them.hp]).toEqual([null, false, 500]);
  });

  it('holds everything behind the guard, and goes on after it', async () => {
    await play('tap');
    const them = stands(10.5, 58.2);
    await tap(them.mob.x, 1, them.mob.z);
    hold('guard');
    await world.frames(3, FRAME);
    const { hp } = them;
    await seconds(1);
    expect([them.hp, combatState.blocking, touchState.led]).toEqual([hp, true, null]);
    letGo('guard');
    await seconds(1.5);
    expect(them.hp).toBeLessThan(hp);
  });

  it('gives up where there is no getting through, and is called off by a tap on the open ground', async () => {
    await play('tap');
    await tap(10, groundYIn(null, 10, 45), 45);
    await seconds(0.3);
    touchState.tap = { x: 640, y: 700 }; // (at their own feet)
    await seconds(1.5);
    expect([touchState.led, from(10, 60) < 3.5]).toEqual([null, true]);
  });
});

it('nobody is helped once the fingers are gone: a window opens, and nothing is held behind it', async () => {
  await play('tap');
  await tap(12, groundYIn(null, 12, 45), 45);
  await seconds(0.5);
  await world.change(() => { useGameStore.setState({ panel: 'inventory' }); resetTouchState(); dropGuide(); });
  const { x, z } = playerState;
  await seconds(0.5);
  await world.change(() => useGameStore.setState({ panel: 'none' }));
  await seconds(0.5);
  expect([playerState.x, playerState.z]).toEqual([x, z]);
});
