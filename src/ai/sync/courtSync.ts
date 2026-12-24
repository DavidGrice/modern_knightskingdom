'use client';
// Agent lifecycle for the court NPCs — Npc.tsx's whole rendered population
// (King Leo, the Queen, Richard, John, Storm, the starter farmers Alric and
// Beda, the settlement and guild residents): every NPC that is revealed, in
// the destination the player is in, and not recruited onto the villager
// roster. CLN-17 merged the two files that kept them — npcSync.ts and
// courtAmbientSync.ts — which watched the same three inputs and differed only
// in which NPCs went to which archetype.
//
// ONE POPULATION (G-12a, OD-17): there were two. The other was the scheduled walkers — `scheduledCourtNpcs`, an NPC
// with `revealAfterQuest && !world`, whom Npc.tsx's CourtNpc walked to a night gathering spot through navSteer, with
// the 'villager' archetype. No NPC was ever one (every NPC with a reveal quest has a world), so that population was
// always empty; the function, the walk and the gathering spot are deleted, and every NPC rendered is a courtier:
//
//   - the 'court' archetype (archetypes.json, requested 2026-08-03), intrinsic ONLY idle_fidget/notice_player —
//     deliberately narrower than 'villager' so a court NPC can never wander off post or flee a raid three regions
//     away, whatever the reasoner scores. Villagers.tsx/Npc.tsx already check agentManager.get(id).intent for
//     PLAY_ANIM/FACE unconditionally (Phase 3, 3.4/3.5/3.7), so giving these NPCs a real Agent is the ONLY change
//     needed for the ambient/notice content to reach them. This was the actual reason the court read as inert, not a
//     missing Action.
//
// Who is rendered is data/cast/presence.ts's courtHere — which also stands the court at a challenge ground while
// Richard's challenge runs there (G-12a), so the campaign's progress is the fourth input.
//
// Cheaply no-op'd like rosterSync.ts: the NPC list is recomputed from three
// inputs every call, so the check compares those INPUTS by reference/value
// instead of the (always fresh) filtered output.

import { agentManager } from '../core/AgentManager';
import { npcMobs } from '@/game/npcMobs';
import { courtHere, type NpcDef } from '@/game/data/npcs';
import { AgentPopulation } from './population';

let lastCompletedQuests: string[] | null = null;
let lastDestination: string | null | undefined;
let lastVillagers: readonly { id: string }[] | null = null;
let lastCampaign: Readonly<Record<string, number>> | null = null;
const court = new AgentPopulation(() => agentManager);

// where the NPC stands, and in which world: with the walkers gone a court NPC is never anywhere else, and his npcMobs
// record may still hold the place he stood in another world (the King's at his castle, when the challenge has moved him).
// (They were all filed under the homestead once, and at his own castle the King was out of everybody's sight and mind:
// he thought once in two seconds, the way somebody does who is a world away, and saw nothing.)
const courtier = (n: NpcDef) => agentManager.spawn(n.id, 'court', n.x, n.z, n.world ?? null);
/** no challenge begun: one object, so a call that leaves the campaign out still no-ops on unchanged inputs */
const NO_CAMPAIGN: Readonly<Record<string, number>> = {};

/** Every court NPC Npc.tsx renders gets (or keeps) an Agent; anyone no longer rendered (quest not yet done, visiting
 *  a different destination, recruited onto the villager roster, a challenge done or left) loses theirs. */
export function syncCourtAgents(
  completedQuests: string[], destination: string | null, villagers: readonly { id: string }[], campaign: Readonly<Record<string, number>> = NO_CAMPAIGN,
) {
  if (completedQuests === lastCompletedQuests && destination === lastDestination && villagers === lastVillagers && campaign === lastCampaign) return;
  // a new place: everyone's Agent is let go and spawned afresh where he stands now — an NPC met in two places (the
  // King at his castle, then moved to a challenge ground) must not keep the Agent, and the place, of the first
  if (destination !== lastDestination) court.reconcile([], courtier);
  lastCompletedQuests = completedQuests;
  lastDestination = destination;
  lastVillagers = villagers;
  lastCampaign = campaign;

  // the exact set Npc.tsx renders
  court.reconcile(courtHere({ destination, completedQuests, campaign, villagers }), courtier);
}

/** Keep each court Agent's tracked position honest against its live rendered
 *  position every frame — same purpose and same one-render-frame caveat as
 *  rosterSync.ts's mirrorVillagerPositions: correct for LOD tiering, not a
 *  source of truth Locomotion should read mid-step. Locomotion is the other
 *  direction of this for a walker with an active MOVE_TO/MOVE_TO_ANCHOR
 *  intent; a 'court' Agent never carries one (its intrinsic list makes that
 *  impossible). */
export function mirrorCourtPositions() {
  court.mirror(npcMobs);
}

/** newGame/loadFromSave already call agentManager.clear() (see
 *  store/sessionReset.ts); without this, this module's own populations and last*
 *  would still think every agent from the last game exists, and never
 *  re-spawn them for the new one — same reasoning as rosterSync.ts's own
 *  resetVillagerAgentSync. */
export function resetCourtAgentSync() {
  lastCompletedQuests = null;
  lastDestination = undefined;
  lastVillagers = null;
  lastCampaign = null;
  court.clear();
}
