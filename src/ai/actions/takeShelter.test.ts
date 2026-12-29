import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { worldEnv } from '@/game/env';
import { rebuildNav } from '@/game/navgrid';
import { useGameStore } from '@/game/store/gameStore';
import type { CharacterConfig, PlacedBuilding, Villager, VillagerJob } from '@/game/types';
import { registerVillagerMob, resetVillagerMobs, villagerAt, villagerMobs } from '@/game/villagerMobs';
import { workSignals } from '@/game/workSignal';
import { audio } from '@/lib/audio';
import type { Agent } from '../core/Agent';
import { createBlackboard } from '../core/Blackboard';
import { scoreAction } from '../core/scoring';
import { TAKE_SHELTER } from './takeShelter';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const NOW = { target: null, now: 100 };
const piece = (id: string, type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id, type, x, z, rot: 0, built: 1, ...over });
const live = (job: VillagerJob, world?: string): Villager => ({ id: 'v1', name: 'Wat', job, world });

/** somebody at (0, 0) of the world they live in */
function somebody(who = live('idle')): Agent {
  useGameStore.setState({ villagers: [who] });
  registerVillagerMob(who.id, 0, 0);
  return { id: who.id, archetype: 'villager', position: { x: 0, y: 0, z: 0 }, region: who.world ?? null, bb: createBlackboard(who.id, 'villager', who.world ?? null), intent: null } as unknown as Agent;
}
const build = (...buildings: PlacedBuilding[]) => { useGameStore.setState({ buildings }); rebuildNav(); };
const wants = (agent: Agent) => scoreAction(TAKE_SHELTER, agent, NOW).score;
/** they set out, and get there */
function goIn(agent: Agent) {
  const run = TAKE_SHELTER.createActivity!();
  run.start(agent, NOW);
  const first = run.update(agent, 0.1, 100);
  agent.bb.movement = { status: 'arrived', distRemaining: 0 };
  return { run, first, then: run.update(agent, 0.1, 100.1) };
}

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  useGameStore.getState().newGame(HERO);
  useGameStore.setState({ nodes: [], notify: () => undefined });
  Object.assign(worldEnv, { time: 0.5, rain: 1 });
});
afterEach(() => {
  Object.assign(worldEnv, { time: 0.5, rain: 0 });
  resetVillagerMobs();
  vi.restoreAllMocks();
});

describe('out of the rain', () => {
  it('goes whoever is about where it rains and has a house to go to', () => {
    const agent = somebody();
    build(piece('m1', 'market_stall', 5, 5), piece('s1', 'storehouse', 12, 0, { built: 0.5 }), piece('s2', 'storehouse', 12, 0, { world: 'template-08' }));
    expect(wants(agent)).toBe(0); // an awning, a house half built, and one in another world
    for (const type of ['storehouse', 'stable', 'tower']) {
      build(piece('s1', type, 12, 0));
      expect([type, wants(agent)]).toEqual([type, 1.8]);
    }
    worldEnv.rain = 0.1;
    expect(wants(agent)).toBe(0);
    worldEnv.rain = 1;
    worldEnv.time = 0.95; // in bed
    expect(wants(agent)).toBe(0);
    worldEnv.time = 0.5;
    villagerMobs.v1.arriving = true;
    expect(wants(agent)).toBe(0);
  });

  it('is not for a world the player is not in, whose weather nobody knows', () => {
    const agent = somebody(live('idle', 'template-08'));
    build(piece('s1', 'storehouse', 12, 0, { world: 'template-08' }));
    expect(wants(agent)).toBe(0);
    useGameStore.setState({ destination: 'template-08' });
    expect(wants(agent)).toBe(1.8);
  });

  it('go none whose work goes on in it: a merchant at the stall, and a builder with a site, in their hours', () => {
    const house = piece('s1', 'storehouse', 12, 0);
    for (const [job, needs] of [['merchant', piece('m1', 'market_stall', 5, 5)], ['builder', piece('w1', 'fence', 5, 5, { built: 0.2 })]] as const) {
      const agent = somebody(live(job));
      worldEnv.time = 0.5;
      build(house);
      expect([job, wants(agent)]).toEqual([job, 1.8]);
      build(house, needs);
      expect([job, wants(agent)]).toEqual([job, 0]);
      worldEnv.time = 0.86; // the evening
      expect([job, wants(agent)]).toEqual([job, 1.8]);
    }
  });

  it('is the nearest door that one can get to, and nobody is to be seen behind it', () => {
    const agent = somebody();
    // (a ring of wall shuts off the nearest)
    const ring = [-1, 0, 1].flatMap((i) => [-1, 1].flatMap((side) => [
      piece(`a${i}${side}`, 'stonewall', -14 + i * 8, side * 12), piece(`b${i}${side}`, 'stonewall', -14 + side * 12, i * 8, { rot: 1 }),
    ]));
    build(piece('shut', 'storehouse', -14, 0), piece('far', 'stable', 40, 0), piece('near', 'storehouse', 22, 0), ...ring);
    const { run, first, then } = goIn(agent);
    expect(agent.intent).toMatchObject({ type: 'MOVE_TO', speed: 'run' });
    expect(workSignals.v1).toEqual({ active: true, targetId: 'near', kind: 'shelter' });
    expect([first, then, villagerMobs.v1.indoors, villagerAt(live('idle'))]).toEqual(['RUNNING', 'RUNNING', 'near', null]);
    run.abort(agent);
    expect([agent.intent, workSignals.v1, villagerAt(live('idle'))]).toEqual([null, undefined, villagerMobs.v1]);
  });

  it('ends when the house comes down', () => {
    const agent = somebody();
    build(piece('s1', 'storehouse', 12, 0));
    const { run } = goIn(agent);
    build();
    expect([run.update(agent, 0.1, 101), villagerMobs.v1.indoors, workSignals.v1]).toEqual(['FAILURE', undefined, undefined]);
  });
});
