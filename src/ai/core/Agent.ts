// NPC_AI_SPEC §1 — an agent owns its blackboard, its senses, its reasoner and
// its actuator. Phase 1 builds the shell and the think tick; the senses
// (phase 6), reasoner (phase 5) and actuator (phase 3) attach here later
// without changing what a think tick IS.
//
// §0.1: nothing in here may touch a transform, a mesh or a mixer. `position`
// is a value the ACTUATOR writes and the agent reads (for LOD and, later, for
// perception queries) — the decision side never assigns to it.

import * as THREE from 'three';
import {
  NEED_IDS,
  archetypeDef,
  needProfile,
  tierDef,
  type ArchetypeDef,
  type NeedId,
  type NeedTuning,
  type SteeringMode,
  type Tier,
} from '../config';
import { createBlackboard, type Blackboard, type MemoryRecord } from './Blackboard';
import type { TargetId } from './TargetRegistry';
import { tickReasoner, type Activity } from './Reasoner';
import { tickSenses } from './Perception';
import { recall as recallMemory } from './Memory';
// AgentManager.ts imports Agent (this file) at its own top level to
// construct instances in spawn() — a real cycle, referenced here only
// inside the `intent` setter body below, never at this module's own
// top-level scope. See that setter's own comment for why this is safe.
import { agentManager, tierChangeHooks } from './AgentManager';
// A second, longer cycle for the same reason: gameStore.ts imports
// store/slices/sessionSlice.ts, which imports store/sessionReset.ts, which imports sync/rosterSync.ts and
// sync/courtSync.ts (for resetVillagerAgentSync/resetCourtAgentSync),
// which import agentManager from AgentManager.ts above, which imports this
// file — so gameStore.ts -> ... -> Agent.ts -> gameStore.ts. Only ever
// dereferenced inside think()'s body below, never at this module's
// top-level scope, same rule, verified the same way (a real production
// build, not just tsc).
import { useGameStore } from '@/game/store/gameStore';
import { carryCapacityOf } from '@/game/data/attributes';
import { tripTimes } from '@/game/data/trips';
import { worldEnv } from '@/game/env';

/** the length of day (seconds) that config/needs.json has its rates for */
const RATED_DAY = 720;

/** NPC_AI_SPEC §3.1 / PHASE_3_4_5_ACTUATION_AND_REASONER.md §3.1 — the
 *  output crossing the decision→actuation boundary. Written by the
 *  reasoner (phase 5), read by Locomotion/AnimationController (iteration
 *  3.3+) — never the reverse. Does not belong on Blackboard: Blackboard is
 *  belief/need state the reasoner scores AGAINST, Intent is what it
 *  produces, a different thing. ATTACK is deferred — combat is out of
 *  scope through phase 5 (§5.9). */
export type Intent =
  | { type: 'MOVE_TO'; position: { x: number; z: number }; speed: 'walk' | 'run'; stopDistance: number }
  | { type: 'MOVE_TO_ANCHOR'; targetId: TargetId; anchorName: string; speed: 'walk' | 'run' }
  | { type: 'PLAY_ANIM'; clip: string; loop: boolean; anchored: boolean }
  | { type: 'FACE'; target: { x: number; z: number } }
  | { type: 'IDLE' };

export class Agent {
  readonly id: string;
  readonly archetype: string;
  readonly def: ArchetypeDef;
  readonly bb: Blackboard;

  /** world position, in the same coordinate space as playerState */
  readonly position = new THREE.Vector3();
  yaw = 0;

  /** which world this agent lives in; null = the home meadow, otherwise a
   *  destination id (see game/data/worlds.ts). §8's tier D is "different
   *  region". */
  region: string | null;

  // --- actuation (phase 3), iteration 3.2 — a plain mutable field, same
  // shape as position/yaw above: the reasoner (phase 5) writes it,
  // Locomotion/AnimationController (3.3+) read it. null until something
  // assigns one; every agent starts here.
  //
  // Backed by a private field + accessor (iteration 3.6) purely so
  // `intentSetAt` can be stamped automatically on every assignment, for
  // §9's overlay "elapsed since this intent started" readout — every
  // existing call site (`agent.intent = {...}`) is unchanged, an accessor
  // is transparent to assignment syntax.
  private _intent: Intent | null = null;
  /** AgentManager.now (the AI clock, not wall time — see AgentManager.ts's
   *  own header on why: it must freeze with the game, and this project's dt
   *  clamp already makes wall time diverge from it) at the last `intent`
   *  assignment. Reads `agentManager` lazily inside the setter body only —
   *  a real AgentManager<->Agent import cycle (AgentManager.ts imports
   *  Agent at its top level to construct instances), but confined to a
   *  function body the same way this module graph's other cycles already
   *  are (gameStore<->TargetRegistry, navgrid->gameStore), verified safe by
   *  a production build each time. */
  intentSetAt = 0;

  get intent(): Intent | null {
    return this._intent;
  }

  set intent(v: Intent | null) {
    this._intent = v;
    this.intentSetAt = agentManager.now;
  }

  // --- reasoner (phase 5), iteration 5.4 — a real home for the winning
  // action's actual behavior. Distinct from `bb.currentActionId`/
  // `currentActionStartedAt` (phase 1's debug-visible mirror of "what's
  // running" — a plain string/timestamp, cheap for the overlay to read)
  // and from `intent` above (what an Activity EMITS toward actuation, not
  // the Activity itself): this is the live object whose `update(agent,dt)`
  // the reasoner calls each think tick, and whose `abort(agent)` must run
  // before anything replaces it. Nothing constructs one yet — 5.6's
  // FleeToSafety/Sleep are the first real implementors.
  currentActivity: Activity | null = null;

  // --- LOD (§8), assigned by AgentManager ---
  tier: Tier = 'A';
  thinkHz: number;
  perceiveHz: number;
  /** §8's steering budget for this tier. Phase 8 is the first thing to
   *  CONSUME it — until then `Locomotion.stepLocomotion` ran the same full
   *  navSteer for every agent on every render frame regardless of tier, so
   *  LOD throttled thinking and not moving. See `steerIntervalFor` there. */
  steering: SteeringMode;
  /** iteration 2.7 — true when the current tier was forced to C by a
   *  windowed region's nav-window bound, distinct from "out of frustum" (the
   *  other way to land on C). §9's debug overlay reads this alongside tier
   *  so "why C" is visible without guessing; also the only reliable way to
   *  test the bound in isolation from frustum/camera state (see
   *  scripts/smoke140.mjs). Set on every refresh, not just tier changes —
   *  setTier() itself no-ops when the tier doesn't change, but the REASON
   *  can still be worth re-confirming. */
  boundCapped = false;
  /** Phase 8 — the third way to land on C, and the only one that is neither
   *  "behind the camera" nor "outside the nav window": in frustum, same
   *  region, but past `LOD.farDistance`. A separate flag rather than a widened
   *  `boundCapped` because those are genuinely different diagnoses and the
   *  overlay has to be able to say which — and because `boundCapped`'s
   *  meaning is already load-bearing for the window-bound smoke test. */
  distanceCapped = false;

  /** Phase 8 — game time when a RENDERER last drove this agent's locomotion
   *  (`Villagers.tsx`/`Npc.tsx`, via `stepLocomotion`), or -1 if one never
   *  has. Read only by `stepUnrenderedAgents` (Locomotion.ts): a tier-D agent
   *  has no rendered figure to step it, so something has to, and this is how
   *  that sweep knows it isn't doubling up with a renderer that IS mounted.
   *  Deliberately not stamped by the sweep's own calls. */
  actuatedAt = -1;

  // --- scheduling (§8), owned by Scheduler ---
  /** seconds of game time banked toward the next think */
  thinkTimer: number;
  /** game time of the previous think; -1 until the first one */
  lastThinkAt = -1;
  thinkCount = 0;

  // --- debug readout (§9) ---
  /** thinks per second actually achieved, averaged over a 1s window */
  measuredHz = 0;
  private hzWindowStart = 0;
  private hzCount = 0;

  private readonly needs: Record<NeedId, NeedTuning>;

  constructor(id: string, archetype: string, x: number, z: number, region: string | null) {
    this.id = id;
    this.archetype = archetype;
    this.def = archetypeDef(archetype);
    this.needs = needProfile(this.def.needProfile);
    this.bb = createBlackboard(id, this.def.needProfile, region);
    this.position.set(x, 0, z);
    this.region = region;

    const t = tierDef(this.tier);
    this.thinkHz = t.thinkHz;
    this.perceiveHz = t.perceiveHz;
    this.steering = t.steering;
    // §8: a random phase offset at spawn, so agents on the same tier don't
    // all come due on the same frame and starve the budget in lockstep.
    this.thinkTimer = Math.random() / this.thinkHz;
  }

  setTier(tier: Tier) {
    if (tier === this.tier) return;
    const from = this.tier;
    this.tier = tier;
    const t = tierDef(tier);
    this.thinkHz = t.thinkHz;
    this.perceiveHz = t.perceiveHz;
    this.steering = t.steering;
    // a tier drop must not leave more time banked than the new, slower period
    const period = 1 / this.thinkHz;
    if (this.thinkTimer > period) this.thinkTimer = period;
    // restart the rate measurement, or the overlay spends a second reporting
    // an average of the old tier and the new one (a 10 Hz agent that just
    // dropped to C reading "7.1/2 Hz" looks like a bug and is not one)
    this.hzWindowStart = this.lastThinkAt < 0 ? 0 : this.lastThinkAt;
    this.hzCount = 0;
    // Phase 8 (§8) — the only place in the system that knows a tier actually
    // changed, as opposed to being re-confirmed. Locomotion registers the one
    // real listener (re-entry snap + dropping a stale coarse path); reached
    // through a hook list, not an import, for the cycle reason AgentManager's
    // own `tierChangeHooks` comment sets out. Called last, so a listener sees
    // the fully-updated agent rather than a half-applied tier.
    for (let i = 0; i < tierChangeHooks.length; i++) tierChangeHooks[i](this, from, tier);
  }

  /** One think tick. Called by the Scheduler at the tier's rate, never from
   *  the render loop (§0.3). `now` is AgentManager's game clock. */
  think(now: number) {
    // Needs decay by the time actually elapsed since the LAST think, not by a
    // fixed dt — which is what makes a tier-D agent thinking at 0.5 Hz end up
    // just as hungry as a tier-A one, with no separate statistical path.
    const elapsed = this.lastThinkAt < 0 ? 0 : now - this.lastThinkAt;
    this.lastThinkAt = now;
    this.thinkCount++;
    this.decayNeeds(elapsed);

    // §4.1/§4.2 — job and carryCapacity are LIVE reads, every think tick,
    // never a stored copy assigned once at spawn (Blackboard.ts's own
    // comment has the full reasoning). Looked up by id against the actual
    // roster each time, not cached on this Agent instance — a villager
    // reassigned via the roster panel, leveled up, or newly equipped with a
    // carrier mid-session is correct again within one think tick. No match
    // (the phase-1 probe, a court NPC, a despawned villager mid-frame)
    // means there is no live economy record to read, so both reset to
    // their "nothing to report" value rather than going stale.
    const gs = useGameStore.getState();
    const villager = gs.villagers.find((v) => v.id === this.id);
    if (villager) {
      this.bb.job = villager.job;
      // Wave 9 · `buildings` feeds externalCapacityBonus (data/attributes.ts):
      // a Storehouse raised in this villager's own settlement lifts what they
      // carry per trip. Passed from the same live getState() read as the
      // roster above, so it is exactly as fresh — a Storehouse that finished
      // construction this second is felt within one think tick, same as a
      // job reassignment or a newly equipped carrier.
      this.bb.carryCapacity = carryCapacityOf(villager, villager.job, gs.buildings, gs.gifts);
      // Wave 10 · the same live-read rule, for the speed half of a trip. Both
      // formulas were already written, tuned and shipped for the pre-AI flat
      // timer (which still uses them, gameStore's tickVillagers) — the AI path
      // simply never consulted them, so a player's investment in a villager's
      // Diligence, trade mastery or a Swift Return trait bought exactly
      // nothing once that villager went AI-driven (nor did the Hermit's
      // bargain cost anything, until data/trips.ts gave both one answer). See bb.tripSpeedMult's own
      // comment for who reads it.
      this.bb.tripSpeedMult = tripTimes(villager, gs);
    } else {
      this.bb.job = null;
      this.bb.carryCapacity = 0;
      this.bb.tripSpeedMult = 1;
    }

    // §6 — perception, BEFORE the reasoner on purpose: `bb.threatLevel` and
    // `bb.beliefs` are inputs the very next line scores against (six shipped
    // actions carry a `not_threatened` consideration), so sensing after
    // deciding would mean every agent reacting to the world as it was one
    // tick ago. Reached through `core/Perception.ts`'s registration seam
    // rather than by importing `src/ai/perception` here — same real
    // circular-import hazard `tickReasoner` below already routes around, see
    // that file's own header. Inert if the perception layer never loaded.
    // `elapsed` is the same dt every other per-tick system in this method
    // uses; the perceive-rate throttle (§6.1/§8) lives inside the seam.
    tickSenses(this, now, elapsed);

    // §5.0/§5.5/§5.6 — assembles, scores, picks a winner from whatever
    // real content has registered itself (src/ai/actions, reached via
    // registerActions() — deliberately NOT a direct import here, see
    // tickReasoner's own comment in Reasoner.ts for the real cycle this
    // avoids), and runs its Activity. `elapsed` (already computed above)
    // is the same dt every other per-tick system in this method uses.
    tickReasoner(this, now, elapsed);

    // rolling think-rate measurement for the overlay
    this.hzCount++;
    const span = now - this.hzWindowStart;
    if (span >= 1) {
      this.measuredHz = this.hzCount / span;
      this.hzCount = 0;
      this.hzWindowStart = now;
    }
  }

  /** Needs go by the day: with the day set longer or shorter than the one the rates are written for, they drain as much
   *  slower or faster, and nobody is worn out before the evening of a long one. */
  private decayNeeds(dt: number) {
    if (dt <= 0) return;
    const n = this.bb.needs, spent = dt * (RATED_DAY / worldEnv.dayLength);
    for (let i = 0; i < NEED_IDS.length; i++) {
      const id = NEED_IDS[i];
      const v = n[id] - this.needs[id].decayPerSec * spent;
      n[id] = v < 0 ? 0 : v;
    }
  }

  /** Satisfy a need directly (§5.7 prorates an affordance's effects through
   *  this). Clamped, because an unclamped need is an unclamped consideration
   *  input and §5.2 is emphatic about where that ends up. */
  addNeed(id: NeedId, delta: number) {
    const v = this.bb.needs[id] + delta;
    this.bb.needs[id] = v < 0 ? 0 : v > 1 ? 1 : v;
  }

  /** §11.2 (Wave 42, E6) — "`agent.recall(query, k)` returning top-k",
   *  verbatim. A thin pass-through to `core/Memory.ts`'s own free function —
   *  the real logic (recency scoring, the top-k slice) lives there rather
   *  than here, the load-bearing reason being that `Memory.ts` can then be
   *  built and unit-verified against a bare `MemoryRecord[]` in isolation,
   *  with no real `Agent` needed to exercise it. `k` stays optional here so
   *  a caller can omit it and still get `recall`'s own default (5, the top
   *  of §11.2's "keep k in the 3-5 range"). */
  recall(query: string, k?: number): MemoryRecord[] {
    return recallMemory(this.bb.memoryStream, query, k);
  }
}
