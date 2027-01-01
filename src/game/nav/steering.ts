'use client';
// CLN-14 · path-following steering and local avoidance, moved verbatim out of game/navgrid.ts.
import navgridConfig from '../../ai/config/navgrid.json';
import type { Round } from '../solidGeometry';
import { standingSolids } from '../solids';
import { AGENT_RADIUS, type WayPoint } from './grid';
import { getNavGrid, navOpen } from './registry';

/** per-agent routing state, stashed on the agent object itself so callers
 *  don't need a parallel registry */
export interface NavAgent {
  x: number;
  z: number;
  /** which NavGrid this agent paths against — matches src/ai/core/Agent's
   *  own `region` field. Absent (undefined) means home, same as null;
   *  existing callers that never set this keep working unchanged. */
  region?: string | null;
  /** Wave 42 (A7) — this agent's own id, so `applyLocalAvoidance` below can
   *  exclude it from its own neighbour scan (`liveAgents`) and give it a
   *  stable per-agent avoidance priority. Optional and additive: a caller
   *  that never sets this (Merchant.tsx — no real `Agent` exists for it yet,
   *  see this wave's own scope-down) simply never self-excludes and gets the
   *  hash-priority default (see `avoidPriority`'s own comment) — it still
   *  gets pushed around by everyone else's avoidance same as before this
   *  wave, just without being able to name itself out of the scan. */
  id?: string;
  /** a wide walker — the merchant, leading his team (Merchant.tsx): its way is found for its breadth (NavGrid.findPath's
   *  `wide`), and it steers on from a corner of that way only once within WIDE_REACH of it, rather than the 1.1 cells
   *  every other walker cuts its corners by, so that it keeps to the room its way was found with. Absent: an ordinary walker. */
  wide?: boolean;
  /** one of the player's own people: his gates and doors are not shut to them (NavGrid.findOwnWay), and where there is no way at all
   *  they stand still, and are let through only after LET_THROUGH. Absent: whoever finds no way goes straight on. */
  own?: boolean;
  /** (`shut`: for how long there has been no way, in seconds; undefined as long as there is one) */
  nav?: { pts: WayPoint[]; i: number; t: number; tx: number; tz: number; shut?: number };
}

/** Nobody of the player's may stand before a wall for good: after so long without any way one is let through (seconds), as a guard is
 *  (Defenders.tsx). */
export const LET_THROUGH = 3;
/** ...and looks for one only so often meanwhile: all of the land is looked through for it (seconds) */
const LOOKS_AGAIN = 4;

/** how near a wide walker comes to a corner of its way before it steers on for the next (NavAgent's `wide`) */
export const WIDE_REACH = 0.5;
/** ...and anybody else, where they would step onto a bench otherwise */
const AT_THE_CORNER = 0.25;
/** how far to the side of their way somebody looks who gives way to another (metres) */
const GIVES_WAY = 0.3;

// ---------------------------------------------------------------------------
// Wave 42 (A7) — NPC_AI_SPEC §7.5's local-avoidance separation steering.
// Lives here, not in `src/ai/`, because navSteer (below) is the one real
// shared steering primitive every caller already routes through — extending
// it is this project's own established precedent (Phase 2's navmesh
// decision, VisionSensor's LOS-via-navgrid decision) over standing up a
// parallel avoidance stack that only the Agent-driven population would use.
// ---------------------------------------------------------------------------

/** The minimal per-agent shape `applyLocalAvoidance` needs to see everyone
 *  else in the scene — deliberately NOT the real `ai/core/Agent` class (this
 *  file must not import it: `Agent.ts` sits in the SAME `gameStore <-> ...
 *  <-> AgentManager <-> Agent` cycle `AgentManager.ts`'s own `WindowBounds`
 *  comment documents, and `game/navgrid.ts` is already deep in that graph
 *  from the other side — see this interface's own populate-once-a-frame
 *  contract below for how the real dependency direction stays safe). */
interface AgentSnapshot {
  id: string;
  position: { x: number; z: number };
  region: string | null;
}

/** Populated once a frame (`AiRuntime.tsx`), not per `navSteer` call — the
 *  same "pass data in, don't import across" shape `AgentManager.ts`'s own
 *  `WindowBounds` already uses for the identical reason. A plain module-level
 *  reference, not a copy: `AgentManager.agents` is a single stable array
 *  instance for the whole session (spawn/despawn `push`/`splice` it in
 *  place, confirmed by reading `AgentManager.ts`), so handing over the
 *  reference once and reading through it every `navSteer` call sees every
 *  later spawn/despawn for free, with no per-frame re-snapshot. */
let liveAgents: readonly AgentSnapshot[] = [];

export function setLiveAgents(agents: readonly AgentSnapshot[]): void {
  liveAgents = agents;
}

/** §7.5's "small per-agent priority", DERIVED rather than authored (zero new
 *  data to maintain): a cheap FNV-1a hash of the id, folded into 0..1 and
 *  memoized so it costs one pass over the string once per agent ever, not
 *  once per neighbour pair per frame. Two ids landing on the same rank is
 *  possible but harmless — a tie just means neither yields more than the
 *  other for that one pair, the same outcome as if no priority scheme
 *  existed at all, not a crash or a stuck deadlock. */
const avoidPriorityCache = new Map<string, number>();

function avoidPriority(id: string): number {
  let p = avoidPriorityCache.get(id);
  if (p !== undefined) return p;
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  p = ((h >>> 0) % 1000) / 1000;
  avoidPriorityCache.set(id, p);
  return p;
}

// Module-level scratch, reused by every `navSteer` call, so this per-frame
// neighbour scan (§0.4 — a real render-frame cost at 6-20 agents, unlike
// `Memory.ts`'s rare-event writes) adds no allocation of its OWN: the one
// object per `navSteer` call that already existed (its own final `return`,
// every call site's immediate-destructure target since iteration 2.2) is
// the only allocation, unchanged by this wave.
const _avoid = { nx: 0, nz: 0 };

/**
 * NPC_AI_SPEC §7.5 — the separation-steering math itself, exported as a real,
 * reusable function rather than a private closure specifically so a FUTURE
 * wave can wire this identical, already-tuned formula into the enemies' AI
 * (`game/enemyAi/`)/`Defenders.tsx` without redesigning anything. Neither is covered by THIS
 * wave: both bypass `navSteer` entirely today (the enemies' AI calls
 * `findPath` directly — `rebuildNav` is game/directors/navMaintenance.ts's — and already runs its own ad hoc
 * pack-separation among enemies only; `Defenders.tsx` has no separation at
 * all) — migrating either onto this is real, separately-reviewable work this
 * bundle deliberately does not take on. See this wave's own plan for the
 * full reasoning.
 *
 * `nx, nz` is the base UNIT steering direction `navSteer` already computed
 * (toward the next waypoint, or straight at the goal with no route). This
 * perturbs that direction only — never the caller's `dist` (arrival), which
 * is measured before this runs and passed through untouched — matching
 * §7.5's "perturbs the path rather than replacing it" exactly.
 */
export function applyLocalAvoidance(agent: NavAgent, nx: number, nz: number): { nx: number; nz: number } {
  _avoid.nx = nx;
  _avoid.nz = nz;
  const n = liveAgents.length;
  if (n === 0) return _avoid;

  const cfg = navgridConfig.avoidance;
  const radius2 = cfg.radius * cfg.radius;
  const myRegion = agent.region ?? null;
  const myPriority = agent.id ? avoidPriority(agent.id) : 0.5;
  let rx = 0;
  let rz = 0;

  for (let i = 0; i < n; i++) {
    const other = liveAgents[i];
    if (agent.id && other.id === agent.id) continue;
    if ((other.region ?? null) !== myRegion) continue;
    const dx = agent.x - other.position.x;
    const dz = agent.z - other.position.z;
    const d2 = dx * dx + dz * dz;
    // d2 < 1e-6 guards the same degenerate divide-by-zero navSteer's own
    // `dist || 1` comment above already worries about — two agents occupying
    // the exact same point have no well-defined "away" direction to push
    // along, so this pair is simply skipped rather than producing a NaN.
    if (d2 >= radius2 || d2 < 1e-6) continue;
    const d = Math.sqrt(d2);
    // Each neighbour's own raw inverse-distance push (1/d) is capped to
    // maxPush INDIVIDUALLY, before the priority scaling below, not only on
    // the final summed vector — see navgrid.json's `avoidance._doc` for why
    // this two-stage clamp is required, not decorative: within the entire
    // 1.2 m radius, 1/d alone is already >= 0.83, above maxPush at every
    // distance in range, so a single-stage sum-then-clamp made the
    // higher-priority agent's REDUCED push and the lower-priority agent's
    // FULL push both saturate to the identical maxPush for any lone
    // neighbour — silently erasing the doorway-standoff asymmetry this
    // exists for. Capping first, then scaling by yieldMul, keeps the two
    // priority tiers visibly distinct for that common case.
    const yieldMul = myPriority > avoidPriority(other.id) ? cfg.yieldPush : 1;
    const w = Math.min(1 / d, cfg.maxPush) * yieldMul; // inverse-distance weighted, per §7.5
    rx += (dx / d) * w;
    rz += (dz / d) * w;
  }
  if (rx === 0 && rz === 0) return _avoid;

  // Second clamp stage, over the SUMMED vector: with a single neighbour this
  // never fires (each per-neighbour term above is already <= maxPush), but
  // with several neighbours in range at once their already-capped
  // contributions can still add up past maxPush — this is what keeps the
  // crowd case bounded (verified live: deflection plateaus rather than
  // growing unboundedly as more agents crowd in).
  const rlen = Math.hypot(rx, rz);
  if (rlen > cfg.maxPush) {
    const s = cfg.maxPush / rlen;
    rx *= s;
    rz *= s;
  }

  const fx = nx + rx;
  const fz = nz + rz;
  const flen = Math.hypot(fx, fz) || 1;
  _avoid.nx = fx / flen;
  _avoid.nz = fz / flen;
  return _avoid;
}

// ---------------------------------------------------------------------------
// The trees and the rocks (solids.ts's standingSolids) are not in the grid — stamped there they would send most
// gatherers back from the trunk or boulder they work at (ROADMAP.md, "Bugfix: the village's huts and the signpost
// stopped nobody") — so a walker steers round them instead, on its way to wherever it is going.
// ---------------------------------------------------------------------------

/** how far beyond the edge of the room a trunk or boulder needs (its circle and a walker's AGENT_RADIUS) a walker
 *  begins to steer round it */
const STEER_AHEAD = 1.5;
/** a walker making for a point within this of a trunk's or boulder's circle is walking up to it, and does not steer
 *  round it (a gatherer's anchor is 1.3 m from a tree's centre, 1.2 m from a rock's: ai/core/AnchorResolution.ts) */
const WALKING_UP = 1;

/** whether a tree or a rock stands so near to a spot that a walker is turned off it (steerRound) before they are AT_THE_CORNER */
const isByRound = (region: string | null, { x, z }: { x: number; z: number }): boolean => (
  standingSolids(region).some((c) => Math.hypot(c.x - x, c.z - z) < c.r + AGENT_RADIUS + AT_THE_CORNER)
);

const _round = { nx: 0, nz: 0 };

/**
 * The unit direction (nx, nz) of a walker at (x, z) making for (tx, tz), turned round the nearest tree or rock
 * standing in `region` that it would pass within AGENT_RADIUS of: once within STEER_AHEAD of that room, it makes for
 * the line that just grazes it, on the side it already leans to — and from inside it, square to the centre and a
 * little out. A tree or rock behind the walker, one its way passes clear of, and one it is walking up to change
 * nothing. Like applyLocalAvoidance, one scratch object is handed back: read it before the next call.
 */
export function steerRound(
  region: string | null, x: number, z: number, nx: number, nz: number, tx: number, tz: number,
): { nx: number; nz: number } {
  _round.nx = nx;
  _round.nz = nz;
  let near: Round | null = null;
  let nearD = Infinity;
  for (const c of standingSolids(region)) {
    const px = c.x - x, pz = c.z - z;
    const room = c.r + AGENT_RADIUS;
    if (Math.abs(px) > room + STEER_AHEAD || Math.abs(pz) > room + STEER_AHEAD) continue;
    const d = Math.hypot(px, pz);
    if (d > room + STEER_AHEAD || d >= nearD) continue;
    if (px * nx + pz * nz <= 0 || Math.abs(nx * pz - nz * px) >= room) continue;
    if (Math.hypot(tx - c.x, tz - c.z) < c.r + WALKING_UP) continue;
    near = c;
    nearD = d;
  }
  if (!near) return _round;
  const room = near.r + AGENT_RADIUS;
  const ux = (near.x - x) / (nearD || 1), uz = (near.z - z) / (nearD || 1);
  // turned from the way to its centre: by the angle that grazes the room, or past square while inside it
  const a = nearD > room ? Math.asin(room / nearD) : Math.PI / 2 + (1 - nearD / room) * (Math.PI / 4);
  const turn = ux * nz - uz * nx >= 0 ? a : -a;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  _round.nx = ux * cos - uz * sin;
  _round.nz = ux * sin + uz * cos;
  return _round;
}

/** Whether somebody who is close to a spot on the way through a narrow opening (WayPoint's `near`) is right at it, or past it and as
 *  near to the line that leads on from there. Anywhere else being close is enough. */
function isOnLine({ x, z }: { x: number; z: number }, at: WayPoint, next: { x: number; z: number }): boolean {
  const px = x - at.x, pz = z - at.z;
  if (at.near === undefined || Math.hypot(px, pz) < at.near) return true;
  const ax = next.x - at.x, az = next.z - at.z, long = Math.hypot(ax, az) || 1;
  return px * ax + pz * az >= 0 && Math.abs(px * az - pz * ax) / long <= at.near;
}

/**
 * Steering direction from `agent` toward (tx, tz), routed via the grid.
 *
 * Returns a UNIT vector plus the straight-line distance to the real goal, so
 * a caller keeps its existing "am I there yet?" checks unchanged and only
 * swaps which way it steps. Falls back to steering straight when there is no
 * route, which is exactly what every caller did before.
 */
export function navSteer(
  agent: NavAgent, tx: number, tz: number, dt: number,
): { nx: number; nz: number; dist: number; isShut?: boolean } {
  const gdx = tx - agent.x;
  const gdz = tz - agent.z;
  // Guard the DIVISOR only. This used to be `Math.hypot(...) || 1`, which
  // reported a distance of 1 for an agent standing exactly on its target —
  // so every caller's arrival check (`d < 0.4`, `d < 0.6`, `d < 1.2`) failed,
  // they took the keep-walking branch with a zero-length direction vector,
  // and never re-rolled the target because arrival never happened. That is
  // the "walks on the spot forever" bug: a villager whose spawn position
  // equals its first wander target could never leave the degenerate point,
  // and only a raid (which physically displaces them) broke the deadlock.
  const dist = Math.hypot(gdx, gdz);
  const inv = dist || 1;

  const grid = getNavGrid(agent.region ?? null);
  const n = agent.nav ?? (agent.nav = { pts: [], i: 0, t: 0, tx: 0, tz: 0 });
  n.t -= dt;
  if (n.t <= 0 || Math.hypot(tx - n.tx, tz - n.tz) > 3) {
    // stagger recomputes so a whole village does not solve on the same frame
    n.t = 1.1 + Math.random() * 0.8;
    n.tx = tx;
    n.tz = tz;
    let way: WayPoint[] | null = agent.own && grid.isInNarrow(agent.x, agent.z) ? null : grid.findPath(agent.x, agent.z, tx, tz, undefined, undefined, agent.wide);
    if (!way && agent.own && grid.inBounds(agent.x, agent.z)) {
      way = grid.findOwnWay(agent.x, agent.z, tx, tz);
      n.shut = way ? undefined : n.shut ?? 0;
      if (!way) n.t += LOOKS_AGAIN;
    } else n.shut = undefined;
    n.pts = way ?? [];
    n.i = 0;
  }
  const isShut = n.shut !== undefined && dist > 0;
  if (isShut && n.shut! < LET_THROUGH) {
    n.shut! += dt;
    return { nx: 0, nz: 0, dist, isShut };
  }
  // (how near a point of the way counts as there: a little over a cell, or whoever goes by smaller ones would cut its corners)
  const reach = agent.wide ? WIDE_REACH : 1.1 * grid.cellSize;
  // A wide walker steers on for the target itself from the corner before a plan's last point that is only the centre
  // of the target's own cell (findPath's plan to a point ends there): that point can lie to one side of the target or
  // beyond it as he comes to it, and the step to it and back would swing his team round at his shoulder. His timing
  // leaves it out the same way (data/merchantDay.ts's pointsWalked).
  let walked = n.pts.length;
  if (agent.wide && walked > 0
    && Math.hypot(n.pts[walked - 1].x - tx, n.pts[walked - 1].z - tz) <= (grid.cellSize * Math.SQRT2) / 2 + 1e-9) walked--;
  while (n.i < walked) {
    const d = Math.hypot(n.pts[n.i].x - agent.x, n.pts[n.i].z - agent.z), next = n.i + 1 < walked ? n.pts[n.i + 1] : { x: tx, z: tz };
    // (through a door one goes by its middle, or cuts the corner into its jamb)
    if (d < reach && !isOnLine(agent, n.pts[n.i], next)) break;
    // (round the end of a bench nobody cuts the corner, or they would step onto it; but a tree by it would keep them off it for good)
    if (d >= reach || (d >= AT_THE_CORNER && grid.overBenches(agent.x, agent.z, next.x, next.z) && !isByRound(agent.region ?? null, n.pts[n.i]))) break;
    n.i++;
  }

  let baseNx: number, baseNz: number;
  if (n.i >= walked) {
    baseNx = gdx / inv;
    baseNz = gdz / inv;
  } else {
    const w = n.pts[n.i];
    const wd = Math.hypot(w.x - agent.x, w.z - agent.z) || 1;
    baseNx = (w.x - agent.x) / wd;
    baseNz = (w.z - agent.z) / wd;
  }
  // round the trees and rocks — but a wide walker's way already keeps clear of them (NavGrid's wideMask)
  if (!agent.wide) ({ nx: baseNx, nz: baseNz } = steerRound(agent.region ?? null, agent.x, agent.z, baseNx, baseNz, tx, tz));
  // Wave 42 (A7) — §7.5's separation steering, perturbing the DIRECTION only.
  // `dist` above is the real, unperturbed straight-line distance to the
  // actual goal, computed before this runs, so every caller's own "am I
  // there yet?" check is exactly as accurate as it was before this wave.
  const avoided = applyLocalAvoidance(agent, baseNx, baseNz);
  // (nobody gives way into a wall, or up onto the end of a bench: there they keep to their way, which leads clear of both)
  const ax = agent.x + avoided.nx * GIVES_WAY, az = agent.z + avoided.nz * GIVES_WAY;
  if (grid.inBounds(ax, az) && !grid.isWalkable(ax, az, 0, agent.wide)) return { nx: baseNx, nz: baseNz, dist, isShut };
  return { nx: avoided.nx, nz: avoided.nz, dist, isShut };
}

/** Which way somebody goes to (tx, tz), and how far it is: straight there while that is open and clear of trees and
 *  rocks, and else by the way round what stands in between (navSteer). */
export function headFor(agent: NavAgent, tx: number, tz: number, dt: number): { nx: number; nz: number; dist: number } {
  return navOpen(agent.region ?? null, agent.x, agent.z, tx, tz, true) ? straightTo(agent, tx, tz, dt) : navSteer(agent, tx, tz, dt);
}

/** straight to (tx, tz), whatever stands in between */
export const straightTo: (...where: Parameters<typeof headFor>) => ReturnType<typeof headFor> = (agent, tx, tz) => {
  const dx = tx - agent.x, dz = tz - agent.z, dist = Math.hypot(dx, dz);
  return { nx: dx / (dist || 1), nz: dz / (dist || 1), dist };
};
