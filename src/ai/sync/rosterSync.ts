'use client';
// An Agent (core/Agent.ts) for everybody on the villager roster, kept where the game has them.
//
// A sworn defender's is a 'defenderObserver': it sees and remembers, for the threat it is under to be known, and has
// nothing among its Actions (config/archetypes.json), since Defenders.tsx does all a defender does.

import { agentManager } from '../core/AgentManager';
import type { Agent } from '../core/Agent';
import { villagerMobs } from '@/game/villagerMobs';
import { defenderState } from '@/game/defenders';
import { HOME_X, HOME_Z, villagerHomeSpot } from '@/game/data/villagers';
import type { ClaimedPlot, Villager } from '@/game/types';
import { AgentPopulation } from './population';

let lastVillagers: Villager[] | null = null;
let lastClaims: Record<string, ClaimedPlot> = {};
const roster = new AgentPopulation(() => agentManager);
/** whose Agent, last we looked, was in a world nobody sees and kept its own position (mirrorVillagerPositions) */
const unrendered = new Set<string>();

/** Everybody on the roster gets (or keeps) an Agent in the world they live in; whoever has left it loses theirs. Told
 *  by the identity of what it is given, so it costs nothing on a frame that changed nothing. */
export function syncVillagerAgents(villagers: Villager[], claimedWorlds: Record<string, ClaimedPlot>) {
  if (villagers === lastVillagers && claimedWorlds === lastClaims) return;
  const before = lastClaims;
  lastVillagers = villagers;
  lastClaims = claimedWorlds;

  const liveIds = new Set<string>();
  // (a guard who keeps watch in a settlement fights there as one of a band does: game/allies.ts)
  for (const v of villagers.filter(({ job, garrison }) => job !== 'defender' || !garrison)) {
    liveIds.add(v.id);
    const existing = agentManager.get(v.id);
    // their plot was brought in from out of reach (game/claims.ts): they begin anew, at their home on it
    const was = v.world ? before[v.world] : undefined, is = v.world ? claimedWorlds[v.world] : undefined;
    const moved = !!was && !!is && (was.x !== is.x || was.z !== is.z);
    if (moved && villagerMobs[v.id]) Object.assign(villagerMobs[v.id], villagerHomeSpot(v.id, v.world, claimedWorlds));
    if (existing && (moved || existing.archetype !== archetypeOf(v))) {
      // likewise whoever is sworn a defender, or released: an Agent's archetype never changes (core/Agent.ts), so the
      // admit just below makes them another. (One that is not the roster's, the court's that Alric or Beda arrives
      // with, is replaced there: population.ts.)
      roster.forget(v.id);
      unrendered.delete(v.id);
    }
    roster.admit(v, (who) => spawnFor(who, claimedWorlds));
  }

  roster.retire(liveIds, (id) => unrendered.delete(id));
}

function archetypeOf(v: Villager): 'defenderObserver' | 'villager' {
  return v.job === 'defender' ? 'defenderObserver' : 'villager';
}

/** A new Agent stands where its villager does: a defender at his post, somebody the game has drawn before where their
 *  figure was last, and everybody else at their home spot. (All of those once started at the homestead. A settler not
 *  visited since the game was loaded set to work there, and was drawn there: three kilometres from the settlement.) */
function spawnFor(v: Villager, claimedWorlds: Record<string, ClaimedPlot>): Agent {
  const archetype = archetypeOf(v);
  if (archetype === 'defenderObserver') {
    // sworn this very frame, he has no post on record until Defenders.tsx has drawn him: the mirror below puts it right
    const at = defenderState[v.id] ?? { x: HOME_X, z: HOME_Z };
    return agentManager.spawn(v.id, archetype, at.x, at.z, null);
  }
  const at = villagerMobs[v.id] ?? villagerHomeSpot(v.id, v.world, claimedWorlds);
  return agentManager.spawn(v.id, archetype, at.x, at.z, v.world ?? null);
}

/** Every frame, each Agent to where its figure is (it lags by a frame at times, which nothing here minds).
 *
 *  Not in a world nobody sees (tier D, `steering === 'teleport'`): nothing is drawn there, the record of where the
 *  figure is stays as it was, and the Agent moves on by itself (Locomotion.ts's stepUnrenderedAgents). On the frame it
 *  comes back the record is put where the Agent has got to, once. It is left alone meanwhile on purpose: the villagers'
 *  wages ask it who is at work (villagerSlice.ts's villagerAtWork).
 *
 *  A defender's Agent never moves by itself, so it simply follows him, wherever the player is. */
export function mirrorVillagerPositions() {
  for (const agent of roster.agents()) {
    const id = agent.id;
    if (agent.archetype === 'defenderObserver') {
      const ds = defenderState[id];
      if (ds) agent.position.set(ds.x, 0, ds.z);
      continue;
    }
    const mob = villagerMobs[id];
    if (!mob) continue;
    if (agent.steering === 'teleport') {
      unrendered.add(id);
      continue;
    }
    if (unrendered.delete(id)) {
      mob.x = agent.position.x;
      mob.z = agent.position.z;
      continue;
    }
    agent.position.set(mob.x, 0, mob.z);
  }
}

/** newGame/loadFromSave already call agentManager.clear() (see
 *  store/sessionReset.ts); without this, this module's own roster/lastVillagers
 *  would still think every agent from the last game exists, and never
 *  re-spawn them for the new one. */
export function resetVillagerAgentSync() {
  lastVillagers = null;
  lastClaims = {};
  roster.clear();
  // (kept, a villager last seen in another world would have the new game's figure put where its new Agent is)
  unrendered.clear();
}
