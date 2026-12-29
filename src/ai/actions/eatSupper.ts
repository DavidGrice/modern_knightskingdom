// eat_supper: when the day's work is done the homestead's folk have supper by the fire, each in their own place at it
// (game/fireside.ts), with a cup. The meal comes out of the player's stores as it ends (villagerSlice.ts's
// eatSupper). What it is, and who gets it: game/supper.ts.
//
// Only what there is to see of it is here. Whoever is kept from the fire, by the rain, a raid or an evening that is too short,
// or because the player is away or asleep, has eaten by the end of the day all the same (villagerSlice.ts).
import { seatByFire } from '@/game/fireside';
import { isEvening } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { eatsHere, hasSupped, hearth, mealsIn } from '@/game/supper';
import { clearWorkSignal, setWorkSignal, SUPPER, workSignals } from '@/game/workSignal';
import { hashId } from '@/lib/rng';
import type { Agent } from '../core/Agent';
import type { Action, Activity, ActivityStatus } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';
import { seeksShelter } from './takeShelter';

/** how near their place is there (metres): the routine, which has them there all evening, does not move them from it then */
const STOP_DISTANCE = 0.45;
/** how long the meal takes (seconds): two draughts from the cup */
const MEAL = 6;
/** the draught, which is also what puts the cup in their hand (Villagers.tsx) */
export const DRINKS = 'anim_g_drinkgoblet';

/** They do not all begin in the same moment: some a little after the others, up to a third of an hour. */
const comesLater = (id: string): number => (hashId(id) % 10) / 9 / 72;

/** Whether there is a dish for them, besides those for whoever has come to supper already. */
const isLeft = (id: string, stores: Parameters<typeof mealsIn>[0]): boolean => (
  mealsIn(stores) > Object.entries(workSignals).filter(([one, { kind }]) => one !== id && kind === SUPPER).length
);

/** Whether there is supper for them now. The player is there to see it, or it need not be acted; and nobody eats out in the rain
 *  who has a house to run to (asked again and again, or they would stay out in it once they had begun). */
function isCalled(agent: Agent): boolean {
  const st = useGameStore.getState(), who = st.villagers.find((v) => v.id === agent.id);
  return isEvening(worldEnv.time) && isEvening(worldEnv.time - comesLater(agent.id)) && !st.destination
    && !!who && eatsHere(who) && !hasSupped(who) && !!hearth(st.buildings) && isLeft(agent.id, st.inventory) && !seeksShelter(agent);
}

class EatSupperActivity implements Activity {
  private fire: string | null = null;
  /** `movement` is about the last thing they did until they have made a step of this (workActivity.ts's travelStepped) */
  private stepped = false;
  private eating = -1;

  start(agent: Agent): void {
    const st = useGameStore.getState(), fire = hearth(st.buildings), who = st.villagers.find((v) => v.id === agent.id);
    const place = fire && who && seatByFire(who, fire, st);
    if (!place) return; // update() says so
    this.fire = fire.id;
    agent.intent = { type: 'MOVE_TO', position: place, speed: 'walk', stopDistance: STOP_DISTANCE };
    setWorkSignal(agent.id, { active: true, targetId: fire.id, kind: SUPPER });
  }

  update(agent: Agent, dt: number): ActivityStatus {
    const fire = this.fire && hearth(useGameStore.getState().buildings);
    if (!fire || fire.id !== this.fire || (this.stepped && agent.bb.movement.status === 'blocked')) {
      this.abort(agent);
      return 'FAILURE';
    }
    if (this.eating < 0) {
      if (this.stepped && agent.bb.movement.status === 'arrived') {
        agent.intent = { type: 'FACE', target: { x: fire.x, z: fire.z } };
        this.eating = 0;
      }
      this.stepped = true;
      return 'RUNNING';
    }
    if (agent.intent?.type !== 'PLAY_ANIM') agent.intent = { type: 'PLAY_ANIM', clip: DRINKS, loop: true, anchored: true };
    this.eating += dt;
    if (this.eating < MEAL) return 'RUNNING';
    useGameStore.getState().eatSupper(agent.id);
    clearWorkSignal(agent.id);
    return 'SUCCESS';
  }

  abort(agent: Agent): void {
    agent.intent = null;
    clearWorkSignal(agent.id);
  }
}

export const EAT_SUPPER: Action = {
  id: 'eat_supper',
  category: 'needs',
  weight: 1.7, // over what is left of the day's work; under take_shelter's 1.8
  interruptPriority: 2,
  minDuration: 2,
  cooldown: 20, // (after a failure: no use in looking for a place again at every thought)
  considerations: [
    { name: 'supper', input: (agent) => (isCalled(agent) ? 1 : 0), curve: BOOL_CURVE },
    { name: 'not_threatened', input: (agent) => 1 - agent.bb.threatLevel, curve: NOT_THREATENED_CURVE },
  ],
  createActivity: () => new EatSupperActivity(),
};
