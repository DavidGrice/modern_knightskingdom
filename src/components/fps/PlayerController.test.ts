// The player is the first in every frame to be put where they are now, and only then does whatever follows them have its
// turn, whichever of the two was mounted first.
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createElement as h, Fragment, useState } from 'react';
import * as THREE from 'three';
import { gameClock } from '@/game/clock';
import { leaveEngine, manEngine } from '@/game/crew';
import { NPC_BY_ID } from '@/game/data/npcs';
import { EYE_HEIGHT } from '@/game/data/world';
import { figureTurn } from '@/game/facing';
import { mountGround, unmountGround } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { eyeHeight, horses, mountHorse, registerHorse, resetRiding, ridingState } from '@/game/riding';
import { useGameStore } from '@/game/store/gameStore';
import { aimState } from '@/game/targeting';
import { LISTS, LISTS_WORLD } from '@/game/tilt/grounds';
import { rider, tiltOffer } from '@/game/tilt/lists';
import { joustNow, useLists } from '@/game/tilt/now';
import { beginJourney, journeyNow, longWay } from '@/game/travel/journey';
import type { PlacedBuilding } from '@/game/types';
import { SADDLE_Y } from '@/lib/horses';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import { begin } from '@/testing/session';
import MountedHorse from '../world/MountedHorse';
import WorldTicker from '../world/WorldTicker';
import { useWorldFrame } from '../world/useWorldFrame';
import PlayerController from './PlayerController';

vi.mock('@/lib/audio', () => ({ audio: { play() {}, playAt() {}, setLoop() {}, stopVoice() {}, panOf: () => 0 } }));
vi.mock('../world/RiggedProp', () => ({ default: ({ assetId }: { assetId: string }) => h('object3D', { name: assetId }) }));

/** the browser's window, as far as the controller looks at it: who listens to what */
const ears = new Map<string, Set<(e: unknown) => void>>();
const browser = {
  addEventListener: (type: string, hear: (e: unknown) => void) => void (ears.get(type) ?? ears.set(type, new Set()).get(type)!).add(hear),
  removeEventListener: (type: string, hear: (e: unknown) => void) => void ears.get(type)?.delete(hear),
};
const press = (code: string) => ears.get('keydown')!.forEach((hear) => hear({ code })), letGo = (code: string) => ears.get('keyup')!.forEach((hear) => hear({ code }));

beforeAll(() => { vi.stubGlobal('window', browser); vi.stubGlobal('document', { ...browser, hasFocus: () => false }); });
afterAll(() => { vi.unstubAllGlobals(); });

let game: Mounted;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  Object.assign(playerState, { x: 10, y: 0, z: 60, yaw: 0.4, pitch: 0 });
  useGameStore.setState({ paused: false, buildMode: false, panel: 'none', ceremony: null, photoMode: false });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await game.unmount();
  resetRiding();
  useLists.setState({ joust: null });
  useGameStore.setState({ cameraMode: 'fps', destination: null });
  unmountGround();
  for (const id of Object.keys(horses)) delete horses[id];
  vi.useRealTimers();
});

it('sits in the saddle of a galloping horse, not a frame ahead of it', async () => {
  registerHorse('herd', '/assets/props/creatures/l7339200.glb', 10, 60);
  mountHorse('herd');
  game = await mountScene(h(Fragment, null, h(MountedHorse), h(PlayerController), h(WorldTicker)));
  await game.change(() => { vi.advanceTimersByTime(130); });
  press('KeyW');
  const horse = game.scene.getObjectByName('l7339200')!, from = game.camera.position.clone();
  for (let i = 0; i < 20; i++) {
    await game.frames(1, 1 / 60);
    const saddle = horse.getWorldPosition(new THREE.Vector3());
    expect(game.camera.position.distanceTo(saddle.setY(saddle.y + eyeHeight())), `frame ${i}`).toBeLessThan(1e-6);
  }
  expect(horse.parent!.rotation.y).toBeCloseTo(figureTurn(0.4), 9);
  expect(game.camera.position.distanceTo(from), 'metres in a third of a second').toBeGreaterThan(1);
});

it('has moved before whoever follows them, and after the clock, though the build view has had its place meanwhile', async () => {
  // (GameWorld takes the controller out of the scene for the build view, and mounts it anew after: last of all)
  let setBuilding!: (on: boolean) => void;
  const seen: number[] = [], clocked: number[] = [];
  const Follower = () => { useWorldFrame(() => { seen.push(playerState.z); }); return null; };
  const World = () => {
    const [building, set] = useState(false);
    setBuilding = set;
    return h(Fragment, null, building ? null : h(PlayerController), h(WorldTicker), h(Follower));
  };
  const advance = gameClock.advance;
  vi.spyOn(gameClock, 'advance').mockImplementation((dt) => { clocked.push(playerState.z); advance.call(gameClock, dt); });
  game = await mountScene(h(World));
  await game.change(() => setBuilding(true));
  await game.change(() => setBuilding(false));
  press('KeyW');
  await game.frames(5, 1 / 60);
  const before = playerState.z;
  await game.frames(1, 1 / 60);
  expect([clocked.at(-1), seen.at(-1)]).toEqual([before, playerState.z]);
  expect(before - playerState.z, 'a stride northwards').toBeGreaterThan(0.02);
});

it('stands still at a siege engine, whatever keys are down: nor does the figure walk that is seen of them', async () => {
  const engine: PlacedBuilding = { id: 'b901', type: 'oc6096-4', x: 10, z: 50, rot: 0, built: 1 };
  useGameStore.setState({ buildings: [engine], destination: null });
  game = await mountScene(h(Fragment, null, h(PlayerController), h(WorldTicker)));
  press('KeyW');
  await game.frames(2, 1 / 60);
  expect(playerState.speed).toBe(4);
  manEngine('b901', { x: 10, y: 1.6, z: 60, grounded: true });
  await game.frames(60, 1 / 60); // (it comes round to where they look)
  const { x, z } = playerState;
  await game.frames(30, 1 / 60);
  expect([playerState.speed, playerState.x, playerState.z]).toEqual([0, x, z]);
  leaveEngine();
  await game.frames(1, 1 / 60);
  expect([playerState.speed, playerState.z < 60.1 && playerState.z > 59.8], 'back where they were, and on').toEqual([4, true]);
});

it('is taken along the road on a journey, whatever keys are down, and walks on from where that ends', async () => {
  registerHorse('herd', '/assets/props/creatures/l7339200.glb', 10, 60);
  mountHorse('herd');
  game = await mountScene(h(Fragment, null, h(PlayerController), h(WorldTicker)));
  const way: [number, number][] = [[10, 60], [10, -400], [300, -400]];
  beginJourney({ by: 'ride', way, goes: longWay(way), takes: 0, arrive: () => true });
  press('KeyS');
  await game.frames(60, 1 / 60);
  expect([playerState.x, playerState.z < 58, playerState.z > 40]).toEqual([10, true, true]);
  await game.frames(400, 1 / 60);
  expect([journeyNow(), Math.abs(playerState.x - 300) < 25, Math.abs(playerState.z + 400) < 5]).toEqual([null, true, true]);
  letGo('KeyS');
});

it('is taken along by the horse in a joust, whatever keys are down, and it goes its own way; thrown off, they see the sky from the sand in either view', async () => {
  registerHorse('horse2', '/assets/props/creatures/l7339200.glb', 1300, 1000, LISTS_WORLD);
  begin({ destination: LISTS_WORLD, completedQuests: [NPC_BY_ID.richard.revealAfterQuest!], cameraMode: 'third' });
  mountGround(LISTS_WORLD, plate(LISTS.x, 3, LISTS.z, 60));
  vi.spyOn(Math, 'random').mockReturnValue(0.01); // (so good a blow of his unseats them)
  tiltOffer(useGameStore.getState())!.accept!();
  game = await mountScene(h(Fragment, null, h(MountedHorse), h(PlayerController), h(WorldTicker)));
  await game.change(() => { vi.advanceTimersByTime(130); });
  press('KeyS');
  const { tilt } = joustNow()!, eyes = (up: number) => expect.closeTo(3 + up, 6);
  for (let i = 0; i < 400; i++) {
    await game.frames(1, 1 / 60);
    if (tilt.met) break;
    const horse = game.scene.getObjectByName('l7339200')!.parent!, { x, z, yaw } = rider(tilt, 'mine');
    expect([playerState.x, playerState.z, horse.position.x, horse.position.z]).toEqual([x, z, x, z]);
    expect(horse.rotation.y).toBeCloseTo(figureTurn(yaw), 9);
    expect(game.camera.position.y).toEqual(eyes(SADDLE_Y + EYE_HEIGHT));
  }
  await game.frames(20, 1 / 60);
  expect([ridingState.active, game.camera.position.y, playerState.y]).toEqual([false, eyes(0.45), eyes(0)]);
  expect(game.camera.rotation.x).toBeGreaterThan(0.4);
  await game.frames(400, 1 / 60);
  expect([joustNow(), ridingState.thrown]).toEqual([null, null]);
  // (on their feet again, and seen from behind, as they have it)
  expect(Math.hypot(game.camera.position.x - playerState.x, game.camera.position.z - playerState.z)).toBeGreaterThan(1);
});

it('begins a joust from the saddle with a press that does not run on into leaving it, however long the key is held', async () => {
  registerHorse('horse2', '/assets/props/creatures/l7339200.glb', 1300, 1000, LISTS_WORLD);
  begin({ destination: LISTS_WORLD, completedQuests: [NPC_BY_ID.richard.revealAfterQuest!] });
  mountGround(LISTS_WORLD, plate(LISTS.x, 3, LISTS.z, 60));
  mountHorse('horse2');
  Object.assign(playerState, { x: NPC_BY_ID.richard.x, z: NPC_BY_ID.richard.z + 3 });
  game = await mountScene(h(Fragment, null, h(PlayerController), h(WorldTicker)));
  await game.change(() => { vi.advanceTimersByTime(130); });
  await game.frames(3, 1 / 60);
  expect(useGameStore.getState().prompt?.words).toBe('Joust with Richard');
  press('KeyE');
  await game.frames(120, 1 / 60);
  expect([!!joustNow(), ridingState.active, useGameStore.getState().prompt?.words]).toEqual([true, true, 'Leave the joust']);
  letGo('KeyE');
  await game.frames(3, 1 / 60);
  press('KeyE');
  await game.frames(60, 1 / 60);
  expect([joustNow(), ridingState.active]).toEqual([null, false]);
});

it('looks at nobody any more once the view from above has taken their place', async () => {
  game = await mountScene(h(Fragment, null, h(PlayerController)));
  aimState.target = { key: 'enemy:1' } as typeof aimState.target;
  await game.unmount();
  expect(aimState.target).toBeNull();
  game = await mountScene(null);
});

it('jumps as high as there is room over their head, and comes down again', async () => {
  // a plate of 2.8 m by 2.8, so high over the ground
  const highest = async (lid: number) => {
    const plate: PlacedBuilding = { id: 'b902', type: 'gen_48_l420100', x: 10, z: 60, y: lid, rot: 0, built: 1 };
    useGameStore.setState({ buildings: [plate], destination: null });
    game = await mountScene(h(Fragment, null, h(PlayerController), h(WorldTicker)));
    press('Space');
    let top = 0, up = 0;
    for (let i = 0; i < 60; i++) {
      await game.frames(1, 1 / 60);
      if (!i) ears.get('keyup')!.forEach((hear) => hear({ code: 'Space' }));
      top = Math.max(top, game.camera.position.y);
      if (game.camera.position.y > 1.61) up += 1 / 60;
    }
    expect(game.camera.position.y).toBeCloseTo(1.6, 3);
    await game.unmount();
    return [top, up];
  };
  // their crown is 0.2 m over their eyes, and their eyes 1.6 m up
  const [[under, soon], [free]] = [await highest(2.2), await highest(9)];
  expect([under, free]).toEqual([expect.closeTo(2, 6), expect.closeTo(2.48, 1)]);
  expect(soon).toBeLessThan(0.4); // (they fall from it at once, and do not hang there until the jump is spent)
});
