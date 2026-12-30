// take_shelter: it rains, and whoever is about runs for the nearest house they can get into (data/interiors.ts's
// `shelter`), goes in at its door and is out of sight until the rain is over. With no such house where they live they carry
// on in the wet.
//
// It costs nobody their wages (workSignal.ts's SHELTER), and whoever has work that the rain does not stop stays at it
// (villagerRoutine.ts's worksInRain). A foe is worse than rain: flight and cover both score higher.
import { INTERIORS } from '@/game/data/interiors';
import { isBedtime } from '@/game/data/villagers';
import { worldEnv } from '@/game/env';
import { getNavGridOrNull } from '@/game/navgrid';
import { solidsIn } from '@/game/solids';
import { useGameStore } from '@/game/store/gameStore';
import { eveningAt } from '@/game/tavern';
import { inWorld, isBuilt, type PlacedBuilding } from '@/game/types';
import { comeOut, villagerMobs } from '@/game/villagerMobs';
import { worksInRain } from '@/game/villagerRoutine';
import { wayIn } from '@/game/wayOut';
import { clearWorkSignal, setWorkSignal, SHELTER } from '@/game/workSignal';
import { hashId } from '@/lib/rng';
import type { Agent } from '../core/Agent';
import type { Action, Activity, ActivityStatus } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';

/** how near the door is there (metres) */
const STOP_DISTANCE = 0.6;

const isShelter = (b: PlacedBuilding, world: string | null): boolean => !!INTERIORS[b.type]?.shelter && isBuilt(b) && inWorld(b, world);

/** How hard it has to rain for them to mind, 0.15 to 0.6: it comes on and dies away over some seconds, and so they do not all
 *  start in the same moment, nor all come out in one. */
const minds = (id: string): number => 0.15 + (hashId(id) % 10) * 0.05;

/** The weather is that of the world the player is in (worldEnv): of any other nobody knows it. */
const wet = (agent: Agent): boolean => (
  worldEnv.rain > minds(agent.id) && agent.region === (useGameStore.getState().destination ?? null)
);

/** Whether they are free to go in: not in bed, nor still on the road to their new home, nor at work that goes on in the rain, nor
 *  bound for the tavern, which has a roof as well (goToTavern.ts). */
function mayGoIn(agent: Agent): boolean {
  if (isBedtime(worldEnv.time) || villagerMobs[agent.id]?.arriving) return false;
  const st = useGameStore.getState(), who = st.villagers.find((v) => v.id === agent.id);
  return !!who && !worksInRain(who, st) && !eveningAt(agent.id, agent.position, st);
}

const hasShelter = (agent: Agent): boolean => useGameStore.getState().buildings.some((b) => isShelter(b, agent.region));
/** whether they would run for a house now, for whatever else is out in the open and can wait */
export const seeksShelter = (agent: Agent): boolean => wet(agent) && mayGoIn(agent) && hasShelter(agent);

class TakeShelterActivity implements Activity {
  private house: string | null = null;
  /** `movement` is about the last thing they did until they have made a step of this (workActivity.ts's travelStepped) */
  private stepped = false;

  start(agent: Agent): void {
    const grid = getNavGridOrNull(agent.region), solids = solidsIn(agent.region), { x, z } = agent.position;
    let door: { x: number; z: number } | null = null, nearest = Infinity;
    for (const b of useGameStore.getState().buildings) {
      if (!isShelter(b, agent.region)) continue;
      const at = wayIn(b, solids), far = Math.hypot(at.x - x, at.z - z);
      if (far >= nearest || (grid && !grid.reachable(x, z, at.x, at.z))) continue;
      [door, nearest, this.house] = [at, far, b.id];
    }
    if (!door) return; // update() says so
    agent.intent = { type: 'MOVE_TO', position: door, speed: 'run', stopDistance: STOP_DISTANCE };
    setWorkSignal(agent.id, { active: true, targetId: this.house, kind: SHELTER });
  }

  update(agent: Agent): ActivityStatus {
    // no door to be had, or the house has come down over them
    const house = this.house && useGameStore.getState().buildings.find((b) => b.id === this.house);
    if (!house || !isShelter(house, agent.region)) {
      this.abort(agent);
      return 'FAILURE';
    }
    const mob = villagerMobs[agent.id];
    if (this.stepped && mob && agent.bb.movement.status === 'arrived') mob.indoors = house.id;
    this.stepped = true;
    return 'RUNNING'; // (until the rain is over, or something worse comes: the gates below)
  }

  abort(agent: Agent): void {
    agent.intent = null;
    clearWorkSignal(agent.id);
    comeOut(agent.id);
  }
}

export const TAKE_SHELTER: Action = {
  id: 'take_shelter',
  category: 'needs',
  weight: 1.8, // over all work, which stands at 1.2 and 1.4 (gather.ts, haul.ts); under take_cover's 3 and flee_to_safety's 4
  interruptPriority: 2,
  minDuration: 2,
  cooldown: 20, // (after a failure alone: no use in looking for a door again at every thought)
  considerations: [
    { name: 'raining', input: (agent) => (wet(agent) ? 1 : 0), curve: BOOL_CURVE },
    { name: 'may_go_in', input: (agent) => (mayGoIn(agent) ? 1 : 0), curve: BOOL_CURVE },
    { name: 'has_house', input: (agent) => (hasShelter(agent) ? 1 : 0), curve: BOOL_CURVE },
    { name: 'not_threatened', input: (agent) => 1 - agent.bb.threatLevel, curve: NOT_THREATENED_CURVE },
  ],
  createActivity: () => new TakeShelterActivity(),
};
