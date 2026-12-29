// Tam and whom the player has marked.
import { beforeEach, expect, it, vi } from 'vitest';
import { gameClock } from '@/game/clock';
import { useEnemyStore, type EnemyData } from '@/game/combat';
import { clearMarks, markFoes } from '@/game/markedFoes';
import { playerState } from '@/game/playerState';
import { foe } from '@/testing/foes';
import { begin } from '@/testing/session';
import type { Agent, Intent } from '../core/Agent';
import { createBlackboard } from '../core/Blackboard';
import { scoreAction } from '../core/scoring';
import { enemyBeliefId, ensureBelief } from '../perception/Belief';
import { ASSIST_LEADER } from './assistLeader';

const NOW = 100;
let tam: Agent;
/** what he knows of them */
const knows = (...foes: EnemyData[]) => {
  for (const { id, mob } of foes) {
    const belief = ensureBelief(tam.bb, enemyBeliefId(id), NOW);
    belief.confidence = 1;
    belief.lastKnownPosition.set(mob.x, 0, mob.z);
  }
};
const mark = (focus: EnemyData | null, ...others: EnemyData[]) => {
  markFoes([...others, ...(focus ? [focus] : [])].map(({ id }) => ({ id, far: 0 })), focus?.id ?? null);
  gameClock.advance(1);
};
const wants = () => scoreAction(ASSIST_LEADER, tam, { target: null, now: NOW }).score;
/** where he goes to fight; null: he does not */
const goesTo = () => {
  tam.intent = null;
  const activity = ASSIST_LEADER.createActivity!();
  activity.start(tam, { target: null, now: NOW });
  activity.update(tam, 0.1, NOW);
  const goes = tam.intent as Intent | null;
  return goes?.type === 'MOVE_TO' ? goes.position : null;
};

beforeEach(() => {
  vi.restoreAllMocks();
  begin();
  useEnemyStore.getState().clear();
  clearMarks();
  Object.assign(playerState, { x: 0, y: 0, z: 0 });
  tam = { id: 'tam', archetype: 'companion', position: { x: 2, y: 0, z: 0 }, yaw: 0, region: null, intent: null, bb: createBlackboard('tam', 'companion', null) } as unknown as Agent;
});

it('he goes for whom the player has marked before anybody nearer, as far off as that is, and for the one they looked at first', () => {
  const near = foe(8, 0), marked = foe(25, 0), focus = foe(30, 0);
  knows(near, marked, focus);
  expect([wants(), goesTo()]).toEqual([0, { x: 8, z: 0 }]); // (nothing frightens him yet)
  mark(null, marked, focus);
  expect([wants(), goesTo()]).toEqual([expect.closeTo(3), { x: 25, z: 0 }]);
  mark(focus);
  expect(goesTo()).toEqual({ x: 30, z: 0 });
});

it('he goes farther from the player for one of these than he otherwise would, but not for one beyond that', () => {
  const near = foe(24, 0), marked = foe(34, 0);
  knows(near, marked);
  tam.position.x = 24;
  tam.bb.threatLevel = 1;
  expect([wants(), goesTo()]).toEqual([0, null]);
  mark(marked);
  expect([wants(), goesTo()]).toEqual([expect.closeTo(3), { x: 34, z: 0 }]);
  marked.mob.x = 37;
  knows(marked);
  expect([wants(), goesTo()]).toEqual([0, null]);
});

it('he does not linger over one who has fallen: the next is his, or nobody', () => {
  const fallen = foe(4, 0), next = foe(14, 0);
  knows(fallen, next);
  mark(fallen, next);
  expect(goesTo()).toEqual({ x: 4, z: 0 });
  fallen.mob.state = 'dying';
  expect(goesTo()).toEqual({ x: 14, z: 0 });
  clearMarks(); // (nor over one who was not marked)
  tam.bb.threatLevel = 1;
  expect(goesTo()).toEqual({ x: 14, z: 0 });
  useEnemyStore.getState().clear(); // (gone from the field, though not from his mind)
  expect([wants(), goesTo()]).toEqual([0, null]);
});

it('one up on a wall is out of his reach, marked or not', () => {
  const above = foe(6, 0), below = foe(14, 0);
  above.mob.elevated = true;
  knows(above, below);
  tam.bb.threatLevel = 1;
  expect(goesTo()).toEqual({ x: 14, z: 0 });
  mark(above);
  expect(goesTo()).toEqual({ x: 14, z: 0 });
});

it('he runs to where he hears a fight', () => {
  const noise = ensureBelief(tam.bb, 'noise:combat', NOW);
  noise.confidence = 0.35;
  noise.lastKnownPosition.set(12, 0, 0);
  tam.bb.threatLevel = 1;
  expect([wants(), goesTo()]).toEqual([expect.closeTo(3), { x: 12, z: 0 }]);
});

it('he does not set out for one so far from the player that he would be turned back on the way', () => {
  const far = foe(26, 0);
  knows(far);
  tam.bb.threatLevel = 1;
  expect([wants(), goesTo()]).toEqual([0, null]);
  far.mob.x = 20.5; // (within his reach from the end of his leash; yet from the side of it he would be turned back)
  knows(far);
  expect([wants(), goesTo()]).toEqual([0, null]);
  far.mob.x = 19.5;
  knows(far);
  expect([wants(), goesTo()]).toEqual([expect.closeTo(3), { x: 19.5, z: 0 }]);
});

it('he goes for nobody of whom he does not know', () => {
  mark(foe(25, 0));
  expect([wants(), goesTo()]).toEqual([0, null]);
});
