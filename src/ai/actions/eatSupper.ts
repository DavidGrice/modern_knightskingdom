// eat_supper: when the day's work is done the homestead's folk have supper, with a cup: at a long table, as many as have a seat
// there (game/tables.ts), and the others on their feet in their own place by the fire (game/fireside.ts). The meal comes out of
// the player's stores as it ends (villagerSlice.ts's eatSupper). What it is, and who gets it: game/supper.ts.
//
// Only what there is to see of it is here. Whoever is kept from it, by the rain, a raid or an evening that is too short,
// or because the player is away or asleep, has eaten by the end of the day all the same (villagerSlice.ts).
import { isEvening } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { seatOf } from '@/game/seats';
import { eatsHere, hasSupped, isServed, mealsIn } from '@/game/supper';
import { placeAtSupper, type Place } from '@/game/tables';
import { isBuilt } from '@/game/types';
import { villagerMobs } from '@/game/villagerMobs';
import { inTalkWith } from '@/game/villageTalk';
import { clearWorkSignal, setWorkSignal, SUPPER, workSignals } from '@/game/workSignal';
import { hashId } from '@/lib/rng';
import type { Agent } from '../core/Agent';
import type { Action, Activity, ActivityStatus } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';
import { seeksShelter } from './takeShelter';

/** how near their place is there (metres): the routine, which has them by the fire all evening, does not move them from it
 *  then; and behind a bench, where they would stand on it if they came any nearer */
const STOP_DISTANCE = 0.45, BY_THE_BENCH = 0.2;
/** a table that is so far from where it was has been moved (metres) */
const MOVED = 0.3;
/** how long the meal takes by the fire and at table (seconds), and one draught from the cup, after which whoever sits rests as
 *  long */
const MEAL = 6, SEATED_MEAL = 15, DRAUGHT = 3;
/** the draught, which is also what puts the cup in their hand (Villagers.tsx) */
export const DRINKS = 'anim_g_drinkgoblet';
const RESTS = 'anim_r_restpose';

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
    && !!who && eatsHere(who) && !hasSupped(who) && isServed(st.buildings) && isLeft(agent.id, st.inventory) && !seeksShelter(agent);
}

class EatSupperActivity implements Activity {
  private place: Place | null = null;
  /** `movement` is about the last thing they did until they have made a step of this (workActivity.ts's travelStepped) */
  private stepped = false;
  private eating = -1;

  start(agent: Agent): void {
    const st = useGameStore.getState(), who = st.villagers.find((v) => v.id === agent.id);
    this.place = who ? placeAtSupper(who, agent.position, st) : null;
    if (!this.place) return; // update() says so
    agent.intent = { type: 'MOVE_TO', position: this.place.at, speed: 'walk', stopDistance: this.place.seat === undefined ? STOP_DISTANCE : BY_THE_BENCH };
    setWorkSignal(agent.id, { active: true, targetId: this.place.name, kind: SUPPER });
  }

  update(agent: Agent, dt: number): ActivityStatus {
    const { place } = this, piece = place && useGameStore.getState().buildings.find((b) => b.id === place.piece);
    const { seat } = place ?? {}, there = piece && seat !== undefined ? seatOf(piece, seat) : null;
    // (a table that has been moved meanwhile is another one: nobody flies to it)
    if (!piece || !isBuilt(piece) || (there && Math.hypot(there.from.x - place!.at.x, there.from.z - place!.at.z) > MOVED) || (this.stepped && agent.bb.movement.status === 'blocked')) {
      this.abort(agent);
      return 'FAILURE';
    }
    if (this.eating < 0) {
      if (this.stepped && agent.bb.movement.status === 'arrived') {
        agent.intent = { type: 'FACE', target: { x: place.about.x, z: place.about.z } };
        this.eating = 0;
      }
      this.stepped = true;
      return 'RUNNING';
    }
    const mob = villagerMobs[agent.id], clip = there && Math.floor(this.eating / DRAUGHT) % 2 ? RESTS : DRINKS;
    if (agent.intent?.type !== 'PLAY_ANIM' || agent.intent.clip !== clip) agent.intent = { type: 'PLAY_ANIM', clip, loop: true, anchored: true };
    if (mob && there) mob.sits = there;
    this.eating += dt;
    // (whoever is spoken to stays on their seat as long as that takes, and nobody else sits down on it)
    if (this.eating < (there ? SEATED_MEAL : MEAL) || (there && inTalkWith(agent.id))) return 'RUNNING';
    useGameStore.getState().eatSupper(agent.id);
    this.getUp(agent);
    return 'SUCCESS';
  }

  abort(agent: Agent): void {
    agent.intent = null;
    this.getUp(agent);
  }

  private getUp({ id }: Agent): void {
    clearWorkSignal(id);
    delete villagerMobs[id]?.sits;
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
