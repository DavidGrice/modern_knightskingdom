// sleep: at bedtime (data/villagers.ts) a villager goes to bed — their own (villagerSlice.ts's claimBed: each bed has one
// owner, and stands where they live), or with none to be had, to their home spot — and gets up rested.
import { useGameStore } from '@/game/store/gameStore';
import { isBedtime, villagerHomeSpot } from '@/game/data/villagers';
import { onNightSkipped } from '@/game/dayRollover';
import { worldEnv } from '@/game/env';
import { setWorkSignal, clearWorkSignal } from '@/game/workSignal';
import type { Agent } from '../core/Agent';
import { agentManager } from '../core/AgentManager';
import type { Action, Activity, ActivityStatus, Context } from '../core/Reasoner';
import { BOOL_CURVE } from '../core/curves';

/** how near is there (metres) */
const STOP_DISTANCE = 0.6;
/** how much of a day in bed makes somebody rested who was worn out: a little less than a night, for the way there */
const FULL_SLEEP = 0.25;

class SleepActivity implements Activity {
  start(agent: Agent, _ctx: Context): void {
    const gs = useGameStore.getState();
    const spot = gs.claimBed(agent.id) ?? villagerHomeSpot(agent.id, agent.region, gs.claimedWorlds);
    agent.intent = { type: 'MOVE_TO', position: spot, speed: 'walk', stopDistance: STOP_DISTANCE };
    // Reported 2026-07-30: gameStore.ts's legacy tickVillagers timer kept
    // crediting completed hauls (and firing the "hauled supplies" notify)
    // for villagers actually asleep in bed — it only ever trusted
    // workSignals for an ACTIVE gather/haul, never learned this reasoner
    // put someone to bed, so its own proximity fallback just saw "near
    // home" and assumed working. Same signal channel gather.ts/haul.ts
    // already publish through, so villagerAtWork() has one place to check
    // rather than a second parallel "is asleep" query.
    setWorkSignal(agent.id, { active: true, targetId: null, kind: 'sleep' });
  }

  update(agent: Agent, dt: number): ActivityStatus {
    // Energy comes back here and nowhere else. Gathering and the farm go by it (gather.ts, farm.ts): when nothing gave it
    // back, everybody was worn out some 17 minutes into a session, and nobody thought of their work again until the next.
    agent.addNeed('energy', dt / (worldEnv.dayLength * FULL_SLEEP));
    // Same reasoning as FleeToSafetyActivity: stays RUNNING for as long as
    // it keeps winning. `bedtime` gates the action's own score to 0 in the
    // morning, and pickAction's gated-running-action rule (5.6) means
    // minDuration stops protecting it the instant that happens, so
    // something else wins the very next tick — this Activity doesn't
    // decide "morning," the reasoner does.
    return 'RUNNING';
  }

  abort(agent: Agent): void {
    agent.intent = null;
    clearWorkSignal(agent.id);
  }
}

// The player's own night's sleep, and a knock-out, skip the villagers' night too.
onNightSkipped(() => { for (const agent of agentManager.agents) agent.addNeed('energy', 1); });

export const SLEEP: Action = {
  id: 'sleep',
  category: 'needs',
  weight: 1.0, // CATEGORY_WEIGHT.needs
  interruptPriority: 3, // §5.6's own explicit override of needs' CATEGORY_INTERRUPT_PRIORITY default (1) — high enough to override casual work, well below flee_to_safety's 10
  minDuration: 2,
  cooldown: 0,
  // The hour alone. How tired they are does not come into it: whoever has slept would be up again in the middle of the night.
  considerations: [
    { name: 'bedtime', input: () => (isBedtime(worldEnv.time) ? 1 : 0), curve: BOOL_CURVE },
  ],
  createActivity: () => new SleepActivity(),
};
