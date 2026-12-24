// flee_to_safety: a raid is on the homestead, and its folk run for the middle of it (data/villagers.ts's HOME_X/HOME_Z).
// Raids and dragons come for the homestead alone, so its folk alone run: a settlement's people, kilometres away, used
// to set out for it too and were found wherever the raid's end had left them.
import { useEnemyStore } from '@/game/combat';
import { dragonAir, dragonAirBlack } from '@/game/dragonAir';
import { HOME_X, HOME_Z } from '@/game/data/villagers';
import type { Agent } from '../core/Agent';
import type { Action, Activity, ActivityStatus, Context } from '../core/Reasoner';
import { BOOL_CURVE } from '../core/curves';

/** how near is there (metres) */
const STOP_DISTANCE = 0.6;

/** raiders on the homestead, or a dragon over it (which is no enemy in the store: game/dragonAir.ts tells of it) */
const homeUnderAttack = () => useEnemyStore.getState().enemies.some((e) => e.raid) || dragonAir.hostile || dragonAirBlack.hostile;

class FleeToSafetyActivity implements Activity {
  start(agent: Agent, _ctx: Context): void {
    agent.intent = { type: 'MOVE_TO', position: { x: HOME_X, z: HOME_Z }, speed: 'run', stopDistance: STOP_DISTANCE };
  }

  update(_agent: Agent, _dt: number, _now: number): ActivityStatus {
    // Stays RUNNING for as long as it keeps winning — this Activity does
    // not decide "the raid is over," the reasoner does: `raid_active`
    // below gates the action's own score to 0 the instant the raid ends,
    // and pickAction's gated-running-action rule (5.6) means minDuration
    // no longer protects it once that happens, so something else wins on
    // the very next tick. Arriving home doesn't end it either — holding
    // position near home for the rest of the raid is the same behavior
    // the old cascade already had (it stopped moving once close enough,
    // it didn't stop reacting to the raid).
    return 'RUNNING';
  }

  abort(agent: Agent): void {
    agent.intent = null;
  }
}

export const FLEE_TO_SAFETY: Action = {
  id: 'flee_to_safety',
  category: 'survival',
  weight: 4.0, // CATEGORY_WEIGHT.survival
  interruptPriority: 10, // CATEGORY_INTERRUPT_PRIORITY.survival — nothing else in this table can preempt it
  minDuration: 2,
  cooldown: 0,
  considerations: [
    {
      name: 'raid_active',
      input: (agent) => (agent.region === null && homeUnderAttack() ? 1 : 0),
      curve: BOOL_CURVE,
    },
  ],
  createActivity: () => new FleeToSafetyActivity(),
};
