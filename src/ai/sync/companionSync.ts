'use client';
// Wave 25 — Agent lifecycle for Tam, the companion squire. One entity, not a
// roster: falcon.ts's own precedent ("a single always-on companion, not a
// fleet") applies here too, so this is a single spawn/despawn toggle on
// `st.companionRecruited`, not rosterSync.ts's per-id reconciliation loop.
//
// Also the piece that makes "follows across a travelTo()" actually work.
// AgentManager.refreshTiers computes `a.region !== this.activeRegion` every
// tick to decide tier D (AgentManager.ts) — without keeping `agent.region`
// synced to `st.destination`, Tam would drop to tier D (teleport-stepped,
// unrendered) the instant the player travels anywhere: a stale `region:
// null` would never match a real destination id again, and he would be left
// behind at the homestead forever. The position snap on the same frame is
// necessary too: the player's own travel is an instant `pendingTeleport`
// (game/playerState.ts), not a walk, and a destination's coordinate space is
// unrelated to the one Tam was just standing in — pathing "toward" a
// leftover MOVE_TO in a coordinate space that no longer describes the world
// he's in would be nonsensical, so this snaps him instead, exactly matching
// how `pendingTeleport` handles the player's own instant relocation.
// Locomotion.ts's existing `navSteer` try/catch fallback already degrades
// gracefully to straight-line steering for a region with no grid yet (the
// dungeon before its layout generates), so no special-casing is needed here
// for that.
import type { Agent } from '../core/Agent';
import { agentManager } from '../core/AgentManager';
import { playerState } from '@/game/playerState';
import { combatState } from '@/game/combat/state';
import { COMPANION_ID } from '@/game/data/companion';
import { onArrival, onCrossing } from '@/game/realm/crossing';

let spawned = false;
let lastDestination: string | null = null;

// Where the player goes over the edge of a place on their own feet he comes after them, over the same ground, and all that he
// knows holds good.
onCrossing((to) => {
  const agent = spawned && agentManager.get(COMPANION_ID);
  if (!agent || agent.region !== lastDestination) return;
  agent.region = lastDestination = to;
});
// ...and at the end of a journey he is beside them, wherever that is.
onArrival(({ x, z, yaw, place }) => {
  const agent = spawned && agentManager.get(COMPANION_ID);
  if (!agent) return;
  agent.region = lastDestination = place;
  putBehind(agent, x, z, yaw);
});
/** A step behind whoever stands at (x, z) and looks along `yaw`, out of what they look at first. And to the right of them: at a knighting
 *  the camera stands on the left (cameraRig.ts's CEREMONY_ASIDE), and Tam would be between it and the King. */
function putBehind(agent: Agent, x: number, z: number, yaw: number): void {
  const [ahead, right] = [{ x: -Math.sin(yaw), z: -Math.cos(yaw) }, { x: Math.cos(yaw), z: -Math.sin(yaw) }];
  putDown(agent, x - ahead.x * 1.4 + right.x, z - ahead.z * 1.4 + right.z);
}
function putDown(agent: Agent, x: number, z: number): void {
  agent.position.set(x, 0, z);
  // Drop whatever MOVE_TO/FACE he was last holding — it names a point in the world he just left, which means nothing in the one he just
  // arrived in. follow_leader's own next think tick (well within a second at every LOD tier) issues a fresh one against his new,
  // correct surroundings.
  agent.intent = null;
  // …and whoever he saw or heard there: what he believes of them is where they stood, and that spot may be in this world as well
  agent.bb.beliefs.clear();
}

export function syncCompanionAgent(recruited: boolean, destination: string | null): void {
  if (recruited && !spawned) {
    // spawned a metre and a bit off the player's own spot rather than
    // exactly on it, so Tam doesn't render inside the player's own collision
    // volume for the one frame before follow_leader's first think tick moves
    // him.
    agentManager.spawn(COMPANION_ID, 'companion', playerState.x + 1.2, playerState.z + 1.2, destination);
    spawned = true;
    lastDestination = destination;
  } else if (!recruited && spawned) {
    agentManager.despawn(COMPANION_ID);
    spawned = false;
  }
  if (!spawned) return;

  if (destination !== lastDestination) {
    lastDestination = destination;
    const agent = agentManager.get(COMPANION_ID);
    if (agent) {
      agent.region = destination;
      // G-14b · where he is about to be, while his own relocation still waits — either of the two that locomotion.ts's
      // relocate carries out, the later asked for winning as it does there. The change can come after his part of the frame
      // (E on "Return home", a knighting the challenge's runner begins, a blow that knocks him out), and Tam was then put
      // down beside the place just left — kilometres off, ten minutes' run behind him (ROADMAP.md, "Tam was left behind")
      const out = combatState.teleportTo;
      const { x, z, yaw = playerState.yaw } = playerState.pendingTeleport ?? (out ? { x: out[0], z: out[1], yaw: undefined } : playerState);
      putBehind(agent, x, z, yaw);
    }
  }
}

/** newGame/loadFromSave reset — same reasoning rosterSync.ts's own
 *  resetVillagerAgentSync documents: this module's `spawned`/
 *  `lastDestination` are memory of a call already made, and
 *  `agentManager.clear()` alone would leave this thinking Tam's Agent still
 *  exists when the registry that held it has just been wiped. */
export function resetCompanionAgentSync(): void {
  spawned = false;
  lastDestination = null;
}
