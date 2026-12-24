// Requested 2026-08-03 (ROADMAP.md's "Comprehensive AI/animation rig" —
// reactive behaviors): an agent turning to acknowledge the player simply
// walking up, distinct from the existing dialogue greet wave
// (gameStore.pokeNpc() bumps npcGreetSeq, Npc.tsx:58-62), which only fires
// once the player actually initiates a conversation. Nothing reacted to
// mere presence before this.
//
// Deliberately NOT built on full §6 Perception (vision cones/hearing/belief
// decay, NPC_AI_SPEC.md) — that system assumes a navcat-based navmesh stack
// this project never adopted (Phase 2 extended navgrid.ts instead, a
// documented divergence, PHASE_STATUS.md), and nothing here needs line-of-
// sight or memory: a plain squared-distance check against playerState is
// the same one-directional read every other AI/combat file already uses
// (see game/enemyAi/targeting.ts's own distToPlayer), not a new sensor.
import { playerState } from '@/game/playerState';
import type { Agent } from '../core/Agent';
import type { Action, Activity, ActivityStatus, Context } from '../core/Reasoner';
import { BOOL_CURVE, NOT_THREATENED_CURVE } from '../core/curves';
import { pick } from '@/lib/rng';

const NOTICE_RANGE = 5;
/** how long he has to turn to the player before he reacts, and how long the reaction holds him (seconds) */
const TURN = 0.4;
const HOLD = 1.8;
// deliberately NOT anim_r_greet1/regalwave — those are reserved for the
// dialogue greet (see this file's own header), so a passive notice reads
// distinctly from an actual conversation
const REACTION_CLIPS = ['anim_c_attention', 'anim_c_confused'];

class NoticePlayerActivity implements Activity {
  private reacting = false;
  /** when the turn, or then the reaction, began */
  private since = 0;

  start(agent: Agent, ctx: Context): void {
    this.since = ctx.now;
    agent.intent = { type: 'FACE', target: { x: playerState.x, z: playerState.z } };
  }

  update(agent: Agent, _dt: number, now: number): ActivityStatus {
    if (this.reacting) return now - this.since < HOLD ? 'RUNNING' : 'SUCCESS';
    // The think tick that starts an activity runs it as well (core/Reasoner.ts): an intent put down for another then and
    // there is one nobody ever acts on, and he reacted to the player with his back to him
    if (now - this.since < TURN) return 'RUNNING';
    this.reacting = true;
    this.since = now;
    agent.intent = { type: 'PLAY_ANIM', clip: pick(REACTION_CLIPS), loop: false, anchored: true };
    return 'RUNNING';
  }

  abort(agent: Agent): void {
    agent.intent = null;
  }
}

function distToPlayer(agent: Agent): number {
  return Math.hypot(playerState.x - agent.position.x, playerState.z - agent.position.z);
}

export const NOTICE_PLAYER: Action = {
  id: 'notice_player',
  category: 'social',
  weight: 0.8, // CATEGORY_WEIGHT.social
  interruptPriority: 1, // CATEGORY_INTERRUPT_PRIORITY.social
  minDuration: 1,
  // a per-agent cooldown so standing near an NPC doesn't re-trigger every
  // think tick — long enough to read as "already said hello", short enough
  // that leaving and coming back later gets a fresh reaction
  cooldown: 20,
  considerations: [
    { name: 'player_close', input: (agent) => (distToPlayer(agent) < NOTICE_RANGE ? 1 : 0), curve: BOOL_CURVE },
    { name: 'not_threatened', input: (agent) => 1 - agent.bb.threatLevel, curve: NOT_THREATENED_CURVE },
  ],
  createActivity: () => new NoticePlayerActivity(),
};
