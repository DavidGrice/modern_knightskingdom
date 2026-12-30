// go_to_feast: the player calls everybody at home to a feast (game/feast/), and they leave their work for it: they walk to a place
// at one of its tables, as long as there are any, and the others to one round the fire, and eat, drink and look at each other until
// it is over. It is their supper of the day: that they had it is in the save from the moment they were called.
import { feastCalls, feastNow, hasPlace, placeFor, strike, type Place } from '@/game/feast/now';
import { useGameStore } from '@/game/store/gameStore';
import { eatsHere } from '@/game/supper';
import { villagerMobs } from '@/game/villagerMobs';
import { clearWorkSignal, FEAST, setWorkSignal } from '@/game/workSignal';
import { hashId } from '@/lib/rng';
import type { Agent } from '../core/Agent';
import type { Action, Activity, ActivityStatus } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';
import { DRAUGHT, DRINKS, RESTS } from './eatSupper';

/** how near their place is there: by the fire, and behind a bench (metres; eatSupper.ts) */
const STOP_DISTANCE = 0.45, BY_THE_BENCH = 0.2;
/** from farther off than this they run, or it would be over before they came */
const FAR = 25;
/** ...and how near it whoever gets no nearer is there all the same: while nobody is by to see them they walk in leaps (goToTavern.ts) */
const AS_GOOD_AS_THERE = 2;

/** Whether somebody is called to the feast now: whoever has supper from the player's stores, and he is at home. Whoever finds no
 *  place left goes on with their work. */
function isCalled({ id }: Agent): boolean {
  const st = useGameStore.getState(), who = st.villagers.find((v) => v.id === id);
  return feastCalls() && !st.destination && !!who && eatsHere(who) && hasPlace(id);
}

class FeastActivity implements Activity {
  private place: Place | null = null;
  /** `movement` is about the last thing they did until they have made a step of this (workActivity.ts's travelStepped) */
  private stepped = false;
  /** how long they have been there, each from a moment of their own, that they do not all drink at once; -1: they are not yet */
  private there = -1;

  start(agent: Agent): void {
    this.place = placeFor(agent.id);
    if (!this.place) return; // update() says so
    const { at, seat } = this.place, far = Math.hypot(at.x - agent.position.x, at.z - agent.position.z);
    agent.intent = { type: 'MOVE_TO', position: at, speed: far > FAR ? 'run' : 'walk', stopDistance: seat ? BY_THE_BENCH : STOP_DISTANCE };
    setWorkSignal(agent.id, { active: true, targetId: 'feast', kind: FEAST });
  }

  update(agent: Agent, dt: number): ActivityStatus {
    const { place } = this, { status } = agent.bb.movement;
    const isThere = !!place && Math.hypot(agent.position.x - place.at.x, agent.position.z - place.at.z) < AS_GOOD_AS_THERE;
    // (a table on which something has been built is gone, and whoever sat at it finds another place)
    const isShut = this.there < 0 && this.stepped && status === 'blocked' && !isThere;
    if (place && isShut) strike(place);
    if (!place || isShut || !feastNow()?.places.includes(place)) {
      this.abort(agent);
      return 'FAILURE';
    }
    if (this.there < 0) {
      if (this.stepped && isThere && (status === 'arrived' || status === 'blocked')) {
        agent.intent = { type: 'FACE', target: { x: place.about.x, z: place.about.z } };
        this.there = (hashId(agent.id) % 4) * (DRAUGHT / 2);
      }
      this.stepped = true;
      return 'RUNNING';
    }
    const mob = villagerMobs[agent.id], clip = Math.floor(this.there / DRAUGHT) % 2 ? RESTS : DRINKS;
    if (agent.intent?.type !== 'PLAY_ANIM' || agent.intent.clip !== clip) agent.intent = { type: 'PLAY_ANIM', clip, loop: true, anchored: true };
    if (mob && place.seat) mob.sits = place.seat;
    this.there += dt;
    return 'RUNNING'; // (until it is over, or something worse comes: the gates below)
  }

  abort(agent: Agent): void {
    agent.intent = null;
    clearWorkSignal(agent.id);
    delete villagerMobs[agent.id]?.sits;
  }
}

export const GO_TO_FEAST: Action = {
  id: 'go_to_feast',
  category: 'needs',
  weight: 2.05, // over any work, also with a load on their shoulder; under what they do when somebody comes to rob them
  interruptPriority: 2,
  minDuration: 1,
  cooldown: 5, // (after a failure: there may be another place)
  considerations: [
    { name: 'feast', input: (agent) => (isCalled(agent) ? 1 : 0), curve: BOOL_CURVE },
    { name: 'not_threatened', input: (agent) => 1 - agent.bb.threatLevel, curve: NOT_THREATENED_CURVE },
  ],
  createActivity: () => new FeastActivity(),
};
