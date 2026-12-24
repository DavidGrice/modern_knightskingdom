// `roam`: a songbird hops about its perch (the 'ambient' archetype: sync/wildlifeSync.ts).
//
// The walk itself is the one `wander` takes (walkLoop.ts); when and where are its own. `wander` is for the villagers
// nobody draws, round their home. A bird is moved by nothing but its Agent (AmbientWildlife.tsx), so this is open to it
// all the time, seen or not, round the spot it was spawned at.
import { getNavGridOrNull } from '@/game/navgrid';
import { AMBIENT } from '../config';
import type { Agent } from '../core/Agent';
import type { Action } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';
import { WalkToPointActivity, type Walk } from './walkLoop';

/** each bird's perch: where it stood when it first took off. A flock is a small fixed list of ids, each spawned at the
 *  same spot in every session (wildlifeSync.ts), so nothing here ever has to be forgotten. */
const homeSpots = new Map<string, { x: number; z: number }>();

function chooseRoamPoint(agent: Agent): { x: number; z: number } | null {
  const cfg = AMBIENT.roam;
  let home = homeSpots.get(agent.id);
  if (!home) {
    home = { x: agent.position.x, z: agent.position.z };
    homeSpots.set(agent.id, home);
  }
  // no grid (an unknown region) means no walkability opinion: the point is accepted unchecked
  const grid = getNavGridOrNull(agent.region);
  for (let i = 0; i < cfg.samples; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = cfg.minRadius + Math.random() * (cfg.radius - cfg.minRadius);
    const x = home.x + Math.cos(a) * r;
    const z = home.z + Math.sin(a) * r;
    if (!grid || grid.isWalkable(x, z)) return { x, z };
  }
  // every one of them on blocked ground: hold still, and try again after the rest
  return null;
}

/** The hop itself is walkLoop.ts's shared loop (CLN-15): the point comes from
 *  the perch above, the patience from ambient.json's `roam`. */
const HOP: Walk = { pick: chooseRoamPoint, config: AMBIENT.roam };

export const ROAM: Action = {
  id: 'roam',
  category: 'ambient',
  weight: 0.3, // CATEGORY_WEIGHT.ambient
  interruptPriority: 0, // CATEGORY_INTERRUPT_PRIORITY.ambient
  minDuration: 1,
  cooldown: AMBIENT.roam.pauseSec,
  considerations: [
    // never for anybody on the roster, whichever archetype this gets listed under (config/archetypes.json)
    {
      name: 'no_job',
      input: (agent) => (agent.bb.job === null ? 1 : 0),
      curve: BOOL_CURVE,
    },
    // Real and free: Perception (core/Perception.ts) runs unconditionally
    // for every agent regardless of archetype, so `bb.threatLevel` is
    // genuinely populated here too, not a dead read.
    {
      name: 'not_threatened',
      input: (agent) => 1 - agent.bb.threatLevel,
      curve: NOT_THREATENED_CURVE,
    },
  ],
  createActivity: () => new WalkToPointActivity(HOP),
};
