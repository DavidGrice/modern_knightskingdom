import { createElement } from 'react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AiRuntime from '@/ai/AiRuntime';
import { agentManager } from '@/ai/core/AgentManager';
import { useEnemyStore } from '@/game/combat';
import { NPC_BY_ID } from '@/game/data/npcs';
import { SETTLEMENTS } from '@/game/data/settlements';
import { villagerHomeSpot } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { mountGround, unmountGround } from '@/game/ground';
import { playerState } from '@/game/playerState';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, PlacedBuilding, Villager } from '@/game/types';
import { audio } from '@/lib/audio';
import { plate } from '@/testing/ground';
import { mountScene, type Mounted } from '@/testing/scene';
import Villagers from './Villagers';

vi.mock('../character/RiggedFigure', async () => (await import('@/testing/scene')).figures);
vi.mock('../character/LoadoutGear', () => ({ default: () => null }));
vi.mock('../character/Equipment', () => ({ ResourceProp: () => null }));

// The villagers as the player sees them: Villagers.tsx's figures with the AI at work (AiRuntime), measured where the
// scene has them.

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const WAT: Villager = { id: 'home1', name: 'Wat', job: 'idle' };
const GROUND_Y = 2;
const NOON = 0.5;
const game = () => useGameStore.getState();
type Spot = { x: number; z: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

let world: Mounted | null = null;

/** a game loaded at the homestead, with a settlement at the feet of whoever sold the deed, or at `where`: its people */
async function loadWithSettlement(dest: string, buildings: PlacedBuilding[] = [], where?: Spot): Promise<Villager[]> {
  const { founding, giver } = SETTLEMENTS[dest];
  const people = founding.residents.map((r) => ({ ...r, world: dest }));
  const { x, z } = where ?? NPC_BY_ID[giver];
  game().newGame(HERO);
  useGameStore.setState({ villagers: [WAT, ...people], claimedWorlds: { [dest]: { x, z: z + (where ? 0 : 3), groundY: GROUND_Y } }, buildings });
  game().loadFromSave(game().toSave());
  world = await mountScene([createElement(AiRuntime, { key: 'ai' }), createElement(Villagers, { key: 'folk' })]);
  return people;
}
const seconds = (n: number) => world!.frames(n * 30);
async function travel(dest: string) {
  const { x, z } = game().claimedWorlds[dest];
  Object.assign(playerState, { x, z: z - 6 });
  await world!.change(() => {
    useGameStore.setState({ destination: dest });
    mountGround(dest, plate(x, GROUND_Y, z, 60));
  });
  await seconds(1);
}
/** where the scene has them */
const drawn = (v: Villager) => world!.scene.getObjectByName(v.name)!.getWorldPosition(new THREE.Vector3());
const homeOf = (v: Villager) => villagerHomeSpot(v.id, v.world, game().claimedWorlds);

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation(() => undefined as never);
  Object.assign(playerState, { x: 0, z: 26 });
  Object.assign(worldEnv, { time: NOON, night: 0 });
});
afterEach(async () => {
  await world?.unmount();
  world = null;
  useEnemyStore.getState().clear();
  unmountGround();
  agentManager.clear();
  Object.assign(worldEnv, { time: NOON, night: 0 });
  vi.restoreAllMocks();
});

describe("a settlement's people", () => {
  // Their minds go on while the player is at the homestead, with nobody to be seen. In a loaded game they had started
  // from the homestead too: they set to work there, and that is where they were drawn, 3 km from the settlement.
  it.each(Object.keys(SETTLEMENTS))('%s: are to be found there in a loaded game, however long the player stays at home first', async (dest) => {
    const people = await loadWithSettlement(dest);
    await seconds(40);
    await travel(dest);
    for (let minute = 0; minute < 60; minute += 5) {
      for (const p of people) {
        expect([p.name, apart(drawn(p), homeOf(p)) < 30, drawn(p).y]).toEqual([p.name, true, GROUND_Y]);
      }
      await seconds(5);
    }
  });

  it('come along when their plot is brought in from where nobody can walk, and are not there before its ground is', async () => {
    const dest = 'template-08', giver = NPC_BY_ID[SETTLEMENTS[dest].giver];
    const people = await loadWithSettlement(dest, [], { x: giver.x + 420, z: giver.z - 280 });
    await seconds(20);
    await world!.change(() => { useGameStore.setState({ destination: dest }); });
    await seconds(1);
    expect(people.map((p) => world!.scene.getObjectByName(p.name))).toEqual(people.map(() => undefined));
    // as TemplateWorld.tsx does it when the landscape has loaded
    await world!.change(() => { mountGround(dest, plate(giver.x, GROUND_Y, giver.z, 80)); game().bringPlotIn(dest); });
    expect(apart(game().claimedWorlds[dest], giver)).toBeLessThan(1);
    for (let second = 0; second < 20; second++) {
      await seconds(1);
      for (const p of people) expect([p.name, apart(drawn(p), giver) < 25, drawn(p).y]).toEqual([p.name, true, GROUND_Y]);
    }
  });

  it('stay there in a raid on the homestead, whose own folk run for the middle of it', async () => {
    const people = await loadWithSettlement('template-08');
    await seconds(2);
    useEnemyStore.getState().spawn('bandit', 60, 60, true);
    await seconds(25);
    expect(apart(drawn(WAT), { x: 0, z: 0 })).toBeLessThan(1);
    await travel('template-08');
    for (const p of people) expect([p.name, apart(drawn(p), homeOf(p)) < 30]).toEqual([p.name, true]);
  });

  it("sleep in the settlement's bed, or at their own spot there with none left, and leave the homestead's alone", async () => {
    const { x, z } = NPC_BY_ID[SETTLEMENTS['template-08'].giver];
    const bed = (id: string, at: Spot, where?: string): PlacedBuilding => ({ id, type: 'bed', ...at, rot: 0, world: where });
    const there = { x: x + 5, z: z - 4 };
    const people = await loadWithSettlement('template-08', [bed('b901', { x: 9, z: 9 }), bed('b902', { x: 12, z: 9 }), bed('b903', there, 'template-08')]);
    await travel('template-08');
    Object.assign(worldEnv, { time: 0.98, night: 1 });
    for (const p of people) agentManager.get(p.id)!.bb.needs.energy = 0;
    await seconds(60);
    const asleep = people.filter((p) => apart(drawn(p), there) < 1);
    expect(asleep).toHaveLength(1);
    expect(game().buildings.map((b) => b.owner ?? null)).toEqual([WAT.id, null, asleep[0].id]);
    for (const p of people) if (p !== asleep[0]) expect([p.name, apart(drawn(p), homeOf(p)) < 1]).toEqual([p.name, true]);
  });
});
