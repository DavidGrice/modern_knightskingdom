// go_to_tavern: when the day's work is done the homestead's folk go to the tavern, if there is one (game/tavern.ts), in at its
// door, and are out of sight of whoever is not in there too (game/indoors.ts). They have their supper there, from the player's
// stores (villagerSlice.ts's eatSupper), and sit over their cups until it is time for bed.
import { worldEnv } from '@/game/env';
import { useGameStore } from '@/game/store/gameStore';
import { eveningAt } from '@/game/tavern';
import { isBuilt } from '@/game/types';
import { comeOut, villagerMobs } from '@/game/villagerMobs';
import { clearWorkSignal, setWorkSignal, TAVERN } from '@/game/workSignal';
import { hashId } from '@/lib/rng';
import type { Agent } from '../core/Agent';
import type { Action, Activity, ActivityStatus } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';
import { DRAUGHT, DRINKS, RESTS } from './eatSupper';

/** how near the door they stop (metres), and how near it whoever gets no nearer is at it all the same: while nobody is there to see
 *  them they walk in leaps, from the middle of one cell to that of another (core/Locomotion.ts) */
const STOP_DISTANCE = 0.6, AT_THE_DOOR = 2;
/** how long they sit until they have eaten (seconds), and how many times as long as a draught they rest before the next */
const MEAL = 10, REST = 3;
/** in how hard a rain they run */
const WET = 0.15;
const pace = () => (worldEnv.rain > WET ? 'run' : 'walk');

const evening = (agent: Agent) => eveningAt(agent.id, agent.position, useGameStore.getState());

class TavernActivity implements Activity {
  private tavern: string | null = null;
  private door = { x: 0, z: 0 };
  /** `movement` is about the last thing they did until they have made a step of this (workActivity.ts's travelStepped) */
  private stepped = false;
  /** how long they have been in there, each from a moment of their own, that they do not all drink at once; -1: they are not yet */
  private inside = -1;

  start(agent: Agent): void {
    const to = evening(agent);
    if (!to) return; // update() says so
    this.tavern = to.tavern.id;
    this.door = to.door;
    agent.intent = { type: 'MOVE_TO', position: to.door, speed: pace(), stopDistance: STOP_DISTANCE };
    setWorkSignal(agent.id, { active: true, targetId: this.tavern, kind: TAVERN });
  }

  update(agent: Agent, dt: number): ActivityStatus {
    const tavern = this.tavern && useGameStore.getState().buildings.find((b) => b.id === this.tavern), mob = villagerMobs[agent.id];
    const { status } = agent.bb.movement, isAtDoor = Math.hypot(agent.position.x - this.door.x, agent.position.z - this.door.z) < AT_THE_DOOR;
    if (!tavern || !isBuilt(tavern) || (this.inside < 0 && this.stepped && status === 'blocked' && !isAtDoor)) {
      this.abort(agent);
      return 'FAILURE';
    }
    if (this.inside < 0) {
      if (this.stepped && mob && isAtDoor && (status === 'arrived' || status === 'blocked')) {
        mob.indoors = tavern.id;
        this.inside = 0;
      } else if (agent.intent?.type === 'MOVE_TO') agent.intent.speed = pace(); // (it may begin to rain on the way)
      this.stepped = true;
      return 'RUNNING';
    }
    const round = Math.floor(this.inside / DRAUGHT) + (hashId(agent.id) % (REST + 1)), clip = round % (REST + 1) ? RESTS : DRINKS;
    if (agent.intent?.type !== 'PLAY_ANIM' || agent.intent.clip !== clip) agent.intent = { type: 'PLAY_ANIM', clip, loop: true, anchored: true };
    const before = this.inside;
    this.inside += dt;
    if (before < MEAL && this.inside >= MEAL) useGameStore.getState().eatSupper(agent.id);
    return 'RUNNING'; // (until it is time for bed, or something worse comes: the gates below)
  }

  abort(agent: Agent): void {
    agent.intent = null;
    clearWorkSignal(agent.id);
    comeOut(agent.id);
  }
}

export const GO_TO_TAVERN: Action = {
  id: 'go_to_tavern',
  category: 'needs',
  weight: 1.7, // as eat_supper, in whose place it is
  interruptPriority: 2,
  minDuration: 2,
  cooldown: 20, // (after a failure: no use in trying the door again at every thought)
  considerations: [
    { name: 'tavern_time', input: (agent) => (evening(agent) ? 1 : 0), curve: BOOL_CURVE },
    { name: 'not_threatened', input: (agent) => 1 - agent.bb.threatLevel, curve: NOT_THREATENED_CURVE },
  ],
  createActivity: () => new TavernActivity(),
};
