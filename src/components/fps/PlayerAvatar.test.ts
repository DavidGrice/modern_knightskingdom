// The player's own figure, as it is seen in third person: where it is, which way it looks, and how it holds itself at a
// siege engine. (What it has in its hands is Viewmodel.test.ts's and gear's; which clip it plays, fightClips.test.ts's.)
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createElement as h } from 'react';
import { gameClock } from '@/game/clock';
import { leaveEngine, manEngine } from '@/game/crew';
import { engineAt } from '@/game/engines';
import { figureTurn } from '@/game/facing';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import { runSessionResetHooks } from '@/game/store/sessionHooks';
import type { CharacterConfig, PlacedBuilding } from '@/game/types';
import { ON_A_SEAT } from '@/lib/rig/stances';
import { mountScene, type Mounted } from '@/testing/scene';
import { covers } from '../world/silhouettes';
import PlayerAvatar from './PlayerAvatar';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('@/lib/audio', () => ({ audio: { play() {}, playAt() {}, setLoop() {}, panOf: () => 0 } }));

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
let world: Mounted;
beforeEach(async () => {
  useGameStore.setState({ character: HERO, cameraMode: 'third', emote: null, inventory: {} });
  Object.assign(playerState, { x: 3, y: 1, z: -4, yaw: 0.7, riding: false });
  world = await mountScene(h(PlayerAvatar));
});
afterEach(async () => {
  await world.unmount();
  runSessionResetHooks();
  useGameStore.setState({ character: null, cameraMode: 'fps' });
});
const figure = () => world.scene.getObjectByName('Test');

it('is where they are and looks their way, and is not there for their own eyes', async () => {
  await world.frames(1);
  const { position, rotation } = figure()!.parent!;
  expect([position.toArray(), rotation.y]).toEqual([[3, 1, -4], figureTurn(0.7)]);
  // (and hides the light round whoever stands behind it)
  expect([...covers].map(({ current }) => current)).toEqual([figure()!.parent]);
  await world.change(() => useGameStore.setState({ cameraMode: 'fps' }));
  expect([figure(), [...covers].map(({ current }) => current)]).toEqual([undefined, [null]]);
});

it('is not drawn while a wall behind them keeps the camera at their head', async () => {
  const seen = async (off: number) => {
    world.camera.position.set(3 + off, 2.6, -4);
    await world.frames(1);
    return figure()!.parent!.visible;
  };
  expect([await seen(4), await seen(0.4), await seen(1.5)]).toEqual([true, false, true]);
});

it('sits at an engine that has a seat, for as long as they are at it, and stands at any other', async () => {
  const stances: unknown[] = [];
  for (const type of ['oc4806b2', 'oc6096-4', 'oc6032b1', null]) {
    if (type) {
      const b: PlacedBuilding = { id: `b_${type}`, type, x: 0, z: 0, rot: 0, built: 1 };
      engineAt(b);
      manEngine(b.id, { x: 0, y: 0, z: 0, grounded: true });
    } else leaveEngine();
    gameClock.advance(1 / 30);
    await world.frames(2);
    stances.push(figure()!.userData.stance);
  }
  expect(stances).toEqual([ON_A_SEAT, null, ON_A_SEAT, null]);
});
