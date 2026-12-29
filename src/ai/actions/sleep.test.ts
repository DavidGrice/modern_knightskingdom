import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { wakeAtDawn } from '@/game/dayRollover';
import { worldEnv } from '@/game/env';
import type { CharacterConfig, PlacedBuilding } from '@/game/types';
import { registerVillagerMob, resetVillagerMobs, villagerAt, villagerMobs } from '@/game/villagerMobs';
import { useGameStore } from '@/game/store/gameStore';
import type { Agent } from '../core/Agent';
import { agentManager } from '../core/AgentManager';
import { SLEEP } from './sleep';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const { dayLength, dayCount } = worldEnv;
const energy = (agent: Agent) => agent.bb.needs.energy;
/** so much of a day goes by for them, awake or in bed, in the steps of somebody far off */
function goBy(agent: Agent, share: number, asleep: boolean) {
  const bed = asleep ? SLEEP.createActivity!() : null, step = 2, from = agentManager.now + (agent.lastThinkAt < 0 ? 0 : agent.lastThinkAt);
  bed?.start(agent, { target: null, now: from });
  for (let t = 0; t < share * worldEnv.dayLength; t += step) {
    agent.think(from + t + step);
    bed?.update(agent, step, from + t + step);
  }
  bed?.abort(agent);
}

beforeEach(() => { useGameStore.getState().newGame(HERO); });
afterEach(() => {
  agentManager.clear();
  resetVillagerMobs();
  Object.assign(worldEnv, { time: 0.5, dayLength, dayCount });
});

describe("a night's sleep", () => {
  it('is from ten till half past five, for the rested too', () => {
    const agent = agentManager.spawn('s1', 'villager', 0, 0, null);
    agent.addNeed('energy', 1);
    const wanted = (hour: number) => {
      worldEnv.time = hour / 24;
      return SLEEP.considerations.every((c) => c.input(agent, { target: null, now: 0 }) > 0);
    };
    expect([5.6, 12, 18.5, 21.9].map(wanted)).toEqual([false, false, false, false]);
    expect([22.1, 0, 3, 5.4].map(wanted)).toEqual([true, true, true, true]);
  });

  it('gives back what a day has taken, however long a day is', () => {
    for (const length of [240, 720, 1800]) {
      worldEnv.dayLength = length;
      worldEnv.time = 0.5;
      const agent = agentManager.spawn(`s${length}`, 'villager', 0, 0, null);
      agent.addNeed('energy', 1);
      for (let day = 0; day < 3; day++) {
        goBy(agent, 16.5 / 24, false);
        expect([length, energy(agent) > 0.5, energy(agent) < 0.65]).toEqual([length, true, true]);
        goBy(agent, 7.5 / 24, true);
        expect([length, energy(agent) > 0.98]).toEqual([length, true]);
      }
    }
  });

  it('is theirs too when the player sleeps it away', () => {
    const agent = agentManager.spawn('s1', 'villager', 0, 0, null);
    agent.addNeed('energy', -0.7);
    worldEnv.time = 0.95;
    wakeAtDawn();
    expect(energy(agent)).toBe(1);
  });
});

describe('where they sleep', () => {
  const WAT = { id: 'v1', name: 'Wat', job: 'idle' } as const;
  const piece = (id: string, type: string, x: number): PlacedBuilding => ({ id, type, x, z: 0, rot: 0, built: 1 });
  /** they go to bed, and are there */
  function goToBed(...buildings: PlacedBuilding[]) {
    useGameStore.setState({ villagers: [WAT], buildings });
    const agent = agentManager.spawn(WAT.id, 'villager', 0, 0, null), night = SLEEP.createActivity!();
    registerVillagerMob(WAT.id, 0, 0);
    night.start(agent, { target: null, now: 0 });
    // (what they did before this has them arrived as well)
    agent.bb.movement.status = 'arrived';
    const onTheWay = [night.update(agent, 0.1, 0), { ...villagerMobs.v1 }];
    return { agent, night, onTheWay, there: night.update(agent, 0.1, 0) };
  }

  it('is in their bed, for all to see', () => {
    const { agent, night, onTheWay, there } = goToBed(piece('b1', 'bed', 10));
    expect(agent.intent).toMatchObject({ type: 'MOVE_TO', position: { x: 10, z: 0 }, speed: 'walk' });
    expect([onTheWay, there]).toEqual([['RUNNING', { x: 0, z: 0 }], 'RUNNING']);
    expect([villagerMobs.v1.abed, villagerMobs.v1.indoors, villagerAt(WAT)]).toEqual(['b1', undefined, villagerMobs.v1]);
    night.abort(agent);
    expect(villagerMobs.v1).toEqual({ x: 0, z: 0 });
  });

  it('is in their hut, in at its door and out of sight, though a bed is nearer', () => {
    const { agent, night, there } = goToBed(piece('b1', 'bed', 3), piece('h1', 'hut', 12));
    const { position } = agent.intent as { position: { x: number; z: number } };
    // (its front is to the south, and its walls are a meter from the middle of it)
    expect(position.x).toBeCloseTo(12, 1);
    expect([position.z > 1.05, position.z < 1.6]).toEqual([true, true]);
    expect([there, villagerMobs.v1.abed, villagerMobs.v1.indoors, villagerAt(WAT)]).toEqual(['RUNNING', 'h1', 'h1', null]);
    night.abort(agent);
    expect(villagerAt(WAT)).toEqual({ x: 0, z: 0 });
  });

  it('is another place when it is taken down over them', () => {
    const { agent, night } = goToBed(piece('h1', 'hut', 12));
    useGameStore.setState({ buildings: [piece('b1', 'bed', 3)] });
    expect([night.update(agent, 0.1, 0), villagerAt(WAT)]).toEqual(['FAILURE', { x: 0, z: 0 }]);
  });
});
