import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('@/game/models', async () => (await import('@/testing/models')).models);
vi.mock('./LabFlame', () => ({ default: () => null }));
vi.mock('./Rail', () => ({ ToolRail: () => null, WeaponRail: () => null }));

import { agentManager } from '@/ai/core/AgentManager';
import { WILDLIFE_POPULATION } from '@/ai/sync/wildlifeSync';
import { COMPANION_ID } from '@/game/data/companion';
import { CEDRICS_BARS } from '@/game/data/dressing';
import { INTERIORS, enterSpawnFor, pocketFor } from '@/game/data/interiors';
import { INTERIOR_RESIDENTS, NPC_BY_ID } from '@/game/data/npcs';
import { CEDRIC_CAMP, CEDRIC_REVEAL_QUEST, CEDRIC_WORLD, RESIDENT_TALK_RANGE, inCedricsCamp } from '@/game/data/world';
import { WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { worldEnv } from '@/game/env';
import { NORTH, inFrontOf, yawTo } from '@/game/facing';
import { cellSpots } from '@/game/indoors';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import type { PlacedBuilding } from '@/game/types';
import { audio } from '@/lib/audio';
import { wrapAngle } from '@/lib/math';
import { mountScene, type Mounted } from '@/testing/scene';
import AmbientWildlife from './AmbientWildlife';
import BuildingInteriorRoom from './BuildingInteriorRoom';
import CedricCamp from './CedricCamp';
import Companion from './Companion';
import { DestinationCourtNpcs } from './Npc';

const HERO = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
let mounted: Mounted | null = null;

/** the way a model's own axis points where it is drawn, as a yaw (game/facing.ts) */
function drawnYaw(name: string, axis = new THREE.Vector3(0, 0, 1)): number {
  const model = mounted!.scene.getObjectByName(name)!;
  model.updateWorldMatrix(true, false);
  const way = axis.clone().transformDirection(model.matrixWorld);
  return Math.atan2(-way.x, -way.z);
}
/** how far a yaw is from another, in degrees */
const off = (a: number, b: number) => Math.abs(THREE.MathUtils.radToDeg(wrapAngle(a - b)));
const playerAt = (x: number, z: number) => { Object.assign(playerState, { x, z }); };

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO as never);
  worldEnv.time = 0.5;
});
afterEach(async () => {
  await mounted?.unmount();
  mounted = null;
  agentManager.clear();
  vi.restoreAllMocks();
});

describe('who looks where, as drawn', () => {
  const king = NPC_BY_ID.king;

  /** the King at his castle, in the middle of a fidget: an Agent's turn is 0 until something turns him */
  async function meetKing() {
    useGameStore.setState({ destination: king.world!, completedQuests: [king.revealAfterQuest!] });
    const agent = agentManager.spawn('king', 'court', king.x, king.z, null);
    agent.intent = { type: 'PLAY_ANIM', clip: 'anim_c_think', loop: false, anchored: true };
    mounted = await mountScene(createElement(DestinationCourtNpcs, { dest: WORLD_DESTINATION_BY_ID[king.world!] }));
    return agent;
  }

  it('the King looks out from his post, fidgeting or not', async () => {
    playerAt(king.x, king.z - 40);
    await meetKing();
    expect(off(drawnYaw('King Leo'), king.yaw)).toBeLessThan(1);
    await mounted!.frames(60);
    expect(off(drawnYaw('King Leo'), king.yaw)).toBeLessThan(1);
  });

  it('and turns to whoever comes up to him, from any side, and back to his post when he has gone', async () => {
    playerAt(king.x, king.z - 40);
    const agent = await meetKing();
    for (const [dx, dz] of [[0, -3], [3, 0], [0, 3], [-3, 0]]) {
      playerAt(king.x + dx, king.z + dz);
      await mounted!.frames(45);
      expect(off(drawnYaw('King Leo'), yawTo(king, playerState))).toBeLessThan(2);
      expect(off(agent.yaw, yawTo(king, playerState))).toBeLessThan(2); // and sees that way
    }
    playerAt(king.x - 2.9, king.z + 0.8); // a step to the side: he need not turn for that
    const before = drawnYaw('King Leo');
    await mounted!.frames(45);
    expect(off(drawnYaw('King Leo'), before)).toBeLessThan(0.01);

    playerAt(king.x, king.z + 20);
    await mounted!.frames(60);
    expect(off(drawnYaw('King Leo'), king.yaw)).toBeLessThan(2);
  });

  it('receives a player for a ceremony looking out from his post, the player before him', async () => {
    const before = inFrontOf(king);
    playerAt(king.x + 3, king.z + 3); // (not yet put there)
    useGameStore.setState({ ceremony: { rank: 'Knight' } });
    await meetKing();
    await mounted!.frames(60);
    expect(off(drawnYaw('King Leo'), yawTo(king, before))).toBeLessThan(1);
  });

  it('Tam looks the way he goes', async () => {
    useGameStore.setState({ companionRecruited: true });
    const tam = agentManager.spawn(COMPANION_ID, 'companion', 30, 30, null);
    mounted = await mountScene(createElement(Companion));
    for (const to of [{ x: 40, z: 30 }, { x: 40, z: 20 }, { x: 30, z: 20 }]) {
      const from = { x: tam.position.x, z: tam.position.z };
      tam.intent = { type: 'MOVE_TO', position: to, speed: 'walk', stopDistance: 0.5 };
      await mounted.frames(30);
      expect(Math.hypot(tam.position.x - from.x, tam.position.z - from.z)).toBeGreaterThan(1);
      expect(off(drawnYaw('Tam'), yawTo(from, tam.position))).toBeLessThan(15);
      await mounted.frames(150);
    }
  });

  it('a songbird hops beak first (the beak is on its +x side)', async () => {
    const { id } = WILDLIFE_POPULATION[0];
    const bird = agentManager.spawn(id, 'ambient', 30, 30, null);
    mounted = await mountScene(createElement(AmbientWildlife));
    const from = { x: bird.position.x, z: bird.position.z };
    bird.intent = { type: 'MOVE_TO', position: { x: 40, z: 36 }, speed: 'walk', stopDistance: 0.5 };
    await mounted.frames(60);
    expect(Math.hypot(bird.position.x - from.x, bird.position.z - from.z)).toBeGreaterThan(0.5);
    // (the first of the birds: the others have no Agent here, and lie at the scene's zero)
    expect(off(drawnYaw('/assets/props/creatures/l254600.glb', new THREE.Vector3(1, 0, 0)), yawTo(from, bird.position))).toBeLessThan(15);
  });

  it('whoever keeps a room looks at who comes in by its door, from the back of it, and after him as he goes about', async () => {
    for (const [type, { npc, localX, localZ, reach = RESIDENT_TALK_RANGE }] of Object.entries(INTERIOR_RESIDENTS)) {
      const room = { id: 'b901', type, x: 0, z: 0, rot: 0 } as PlacedBuilding;
      useGameStore.setState({ buildings: [room], interior: room.id });
      const pocket = pocketFor(type, room.id);
      const player = enterSpawnFor(INTERIORS[type], pocket);
      mounted = await mountScene(createElement(BuildingInteriorRoom));
      const keeper = { x: pocket.x + localX, z: pocket.z + localZ };
      expect(off(drawnYaw(npc.name), yawTo(keeper, player)), npc.name).toBeLessThan(30);
      expect(off(player.yaw, yawTo(player, keeper)), npc.name).toBeLessThan(30);
      // whoever comes in is offered the way out first (findTarget.ts), and does not come in on top of him
      expect(Math.hypot(player.x - keeper.x, player.z - keeper.z), npc.name).toBeGreaterThan(reach);

      playerAt(keeper.x + 1, keeper.z);
      await mounted.frames(45);
      expect(off(drawnYaw(npc.name), yawTo(keeper, playerState)), npc.name).toBeLessThan(2);
      await mounted.unmount();
      mounted = null;
    }
  });

  it('the prisoners of a jail look to the door of their room, and after whoever goes about in there', async () => {
    const cell = { id: 'b901', type: 'c6_jail', x: 0, z: 0, rot: 0, built: 1 } as PlacedBuilding, pocket = pocketFor(cell.type, cell.id);
    const prisoner = (id: number, jail: string) => ({ id, kind: 'bandit' as const, name: `Man ${id}`, band: null, day: 1, jail });
    useGameStore.setState({ buildings: [cell], interior: cell.id, prisoners: [prisoner(1, 'b901'), prisoner(2, 'elsewhere'), prisoner(3, 'b901')] });
    playerAt(pocket.x, pocket.z - 40);
    mounted = await mountScene(createElement(BuildingInteriorRoom));
    expect(mounted.scene.getObjectByName('Man 2')).toBeUndefined();
    const spots = cellSpots(cell);
    for (const [name, spot] of [['Man 1', spots[0]], ['Man 3', spots[1]]] as const) {
      const at = mounted.scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
      expect([at.x, at.z]).toEqual([expect.closeTo(spot.x, 6), expect.closeTo(spot.z, 6)]);
      expect(off(drawnYaw(name), NORTH)).toBeLessThan(1);
    }
    // (the second of them stands on the straw, not in it)
    const feet = (name: string) => mounted!.scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3()).y;
    expect(feet('Man 3') - feet('Man 1')).toBeGreaterThan(0.1);
    playerAt(spots[0].x + 1.5, spots[0].z);
    await mounted.frames(60);
    expect(off(drawnYaw('Man 1'), yawTo(spots[0], playerState))).toBeLessThan(2);
  });

  it('Cedric looks out of his camp, and later through his bars', async () => {
    useGameStore.setState({ destination: CEDRIC_WORLD, completedQuests: [CEDRIC_REVEAL_QUEST] });
    mounted = await mountScene(createElement(CedricCamp));
    const out = yawTo(CEDRIC_CAMP, inCedricsCamp(0, -5)); // (its world is turned in the realm)
    expect(off(drawnYaw('Cedric the Bull'), out)).toBeLessThan(1);
    await mounted.change(() => { useGameStore.setState({ defeatedCedric: true }); });
    const cedric = mounted.scene.getObjectByName('Cedric the Bull')!.getWorldPosition(new THREE.Vector3());
    const middle = (axis: 'x' | 'z') => CEDRICS_BARS.reduce((sum, bar) => sum + bar[axis], 0) / CEDRICS_BARS.length;
    expect(off(drawnYaw('Cedric the Bull'), yawTo(cedric, inCedricsCamp(middle('x'), middle('z'))))).toBeLessThan(1);
  });
});
