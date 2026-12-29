// What the player's people know of whom the player has marked.
import { beforeEach, expect, it, vi } from 'vitest';
import { gameClock } from '@/game/clock';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { clearMarks, markFoes, scoutMark } from '@/game/markedFoes';
import { playerState } from '@/game/playerState';
import { foe } from '@/testing/foes';
import { begin } from '@/testing/session';
import type { Agent } from '../core/Agent';
import { createBlackboard } from '../core/Blackboard';
import { enemyBeliefId } from './Belief';
import { updateSenses } from './Senses';

let nobody = 0;
const somebody = (archetype = 'villager', region: string | null = null) => {
  const id = `marks-${++nobody}`;
  return { id, archetype, position: { x: 200, y: 0, z: 200 }, yaw: 0, region, perceiveHz: 4, bb: createBlackboard(id, archetype, region) } as unknown as Agent;
};
const mark = (...foes: EnemyData[]) => {
  markFoes(foes.map(({ id }) => ({ id, far: 0 })), null);
  gameClock.advance(1);
};
/** a second of their senses, and whom they know of then */
const knows = (agent: Agent, now = 10) => {
  for (let i = 0; i < 4; i++) updateSenses(agent, now + i / 4, 0.25);
  return [...agent.bb.beliefs.keys()];
};

beforeEach(() => {
  vi.restoreAllMocks();
  begin();
  useEnemyStore.getState().clear();
  clearMarks();
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
});

it('is where each one is within 40 m, for as long as the mark lasts, whoever may see them', () => {
  const marked = foe(200, 235), agent = somebody(); // (behind them, and farther off than anybody sees)
  const beyond = foe(200, 245), unmarked = foe(235, 200);
  expect(knows(agent)).toEqual([]);
  mark(marked, beyond);
  scoutMark(unmarked.id);
  gameClock.advance(1);
  expect(knows(agent, 20)).toEqual([enemyBeliefId(marked.id)]);
  marked.mob.x = 205;
  knows(agent, 21);
  expect(agent.bb.beliefs.get(enemyBeliefId(marked.id))).toMatchObject({ lastKnownPosition: { x: 205, z: 235 }, isVisibleNow: false });
  // and then it is a memory, which fades
  gameClock.advance(20);
  for (let now = 30; now < 50; now++) knows(agent, now);
  expect(agent.bb.beliefs.size).toBe(0);
});

it('frightens nobody from afar, however many they are, but does when a marked one is near', () => {
  const [marked, ...others] = [230, 232, 234, 236, 238].map((z) => foe(200, z)), agent = somebody();
  mark(marked, ...others);
  for (let now = 10; now < 14; now++) knows(agent, now);
  expect(agent.bb.threatLevel).toBe(0);
  marked.mob.z = 208;
  for (let now = 14; now < 18; now++) knows(agent, now);
  expect(agent.bb.threatLevel).toBeGreaterThan(0.4);
});

it('is told, and nothing they have seen: once out of sight a marked foe is so for them, and only whom they saw goes into their memory', () => {
  const marked = foe(60, 90), agent = somebody(), about = enemyBeliefId(marked.id);
  const saw = () => agent.bb.memoryStream.filter(({ summary }) => summary.startsWith('saw')).length;
  Object.assign(agent.position, { x: 60, z: 60 }); // (where the homestead's grid says what one sees)
  mark(marked);
  knows(agent, 10);
  expect([agent.bb.beliefs.get(about)!.isVisibleNow, saw()]).toEqual([false, 0]);
  marked.mob.z = 62; // (at their side)
  for (let now = 11; now < 14; now++) knows(agent, now);
  expect([agent.bb.beliefs.get(about)!.isVisibleNow, saw()]).toEqual([true, 1]);
  marked.mob.z = 90;
  for (let now = 14; now < 18; now++) knows(agent, now);
  expect(agent.bb.beliefs.get(about)).toMatchObject({ isVisibleNow: false, confidence: 1, lastKnownPosition: { z: 90 } });
  expect(saw()).toBe(1);
});

it('is told to the people of their own world, not to the beasts, and not of the fallen, nor of whoever is up on a wall', () => {
  const marked = foe(200, 230);
  mark(marked);
  expect([somebody('ambient'), somebody('villager', 'template-01'), somebody('companion')].map((agent) => knows(agent).length)).toEqual([0, 0, 1]);
  marked.mob.elevated = true;
  expect(knows(somebody())).toEqual([]);
  marked.mob.elevated = false;
  marked.mob.state = 'dying';
  expect(knows(somebody())).toEqual([]);
});
