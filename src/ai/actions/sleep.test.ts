import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { wakeAtDawn } from '@/game/dayRollover';
import { worldEnv } from '@/game/env';
import type { CharacterConfig } from '@/game/types';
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
