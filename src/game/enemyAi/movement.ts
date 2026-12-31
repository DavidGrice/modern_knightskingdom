// CLN-13 · how an enemy moves: its speed (speedOf) and a skeleton's shamble-then-lunge (paceOf); a step along a route
// round what stands in its way (makePathStep) and the pack's flanking turn (flank); a raider's walk in from the road
// (walkIn, to his own point on his raid's side: G-03), a beaten one's flight (breaksAndRuns, flee) — G-06: a raider's
// at home by the road and off the map (escape) — an idle one's wander; and after it has moved, the pack shouldered apart
// (shoulderApart), and the homestead's pond, water and edge kept to (keepToLand). What is solid stops it last of all
// (frame.ts's holdBack). And (G-03) how many routes the raiders at home may work out in one frame (newRouteFrame).
import * as THREE from 'three';
import { foeName, foesIn, type EnemyData } from '@/game/combat';
import { wayOf } from '@/game/combat/ways';
import { useGameStore, type GameState } from '@/game/store/gameStore';
import { findPath, findPathIn, navOpen, navReachable, navReachableIn, steerRound, HOME_NAV_CELLS } from '@/game/navgrid';
import { heldFor } from '@/game/walking';
import { WORLD_HALF } from '@/game/data/world';
import { HOME_X, HOME_Z } from '@/game/data/villagers';
import { roadEntry, roadEntryOut, roadSpeedMult } from '@/game/data/road';
import { onTheBank } from '@/game/waterworks';
import { arenaState, ARENA_ENV_BY_ID } from '@/game/arena';
import { sought } from './sought';
import { hearthFor, siegeWay } from './targeting';
import { breakPoint } from '@/game/data/enemies';
import type { Mob, Route } from './frame';

/** An enemy's speed, worked out when its figure renders. */
export function speedOf(data: EnemyData): number {
  const baseSpeed =
    data.kind === 'skeleton' ? 2.1
      : data.kind === 'cedric' ? 2.3
      // armored and disciplined — a shade slower than a scrambling bandit
      : data.kind === 'royal' ? 2.4
      // Storm's approach speed climbs with reputation — escalating rematches
      // are about how hard she is to out-time, not extra hit points.
      : data.kind === 'storm' ? 2.6 + Math.min(1.2, (useGameStore.getState().reputation['storm'] ?? 0) * 0.01)
      // Wave 36 (A3): a real horse's pace, not a cosmetic mount — the same
      // 1.9x a mounted DEFENDER already gets over its own on-foot speed
      // (Defenders.tsx), applied to the plain bandit base this donor's
      // war-party slot would otherwise use
      : data.mountAsset ? 2.7 * 1.9
      : 2.7;
  // requested 2026-08-03: the active arena environment's own enemySpeedMult
  // (game/arena.ts) — read whenever the figure renders, like baseSpeed
  // itself; the environment is fixed for a whole arena run
  return data.arena ? baseSpeed * ARENA_ENV_BY_ID[arenaState.env ?? 'earth'].enemySpeedMult : baseSpeed;
}

/** undead pacing (advanced AI): skeletons shamble at a distance, then
 *  lunge horribly once they're close (`dist`: to whatever they close on) */
export function paceOf(data: EnemyData, speed: number, dist: number): number {
  return data.kind === 'skeleton' ? (dist > 8 ? speed * 0.7 : speed * 1.5) : speed;
}

/** G-03 · how many routes the foes at home (makePathStep) may work out in one frame between them. Each may
 *  search the whole grid (HOME_NAV_CELLS) — a long way round a ring of walls took 7-8 ms — and several raiders' timers
 *  running out on one frame stacked them; one over the count keeps his route and asks again the next frame. */
export const ROUTES_PER_FRAME = 2;
const routes = { left: Infinity };
/** A new frame's count of routes (Enemies.tsx's frame, once a frame); until a frame has given one, none is counted. */
export function newRouteFrame(count = ROUTES_PER_FRAME): void {
  routes.left = count;
}

/** A step along a path to (tx, tz), round structures and through real openings (game/navgrid.ts) — the chase of the
 *  player, a crossbow raider closing in on a mark he cannot see, and a raider's on a mark inside the keep's walls. The
 *  path is recomputed on a timer, and whenever the mark has moved far enough that the old one is stale; with no route,
 *  straight at it — unless `siege` (a raider at home) and the mark is shut off from him, in the keep or out of it, or
 *  behind the player's own walls: then the way to the piece he is to batter (targeting.ts's siegeWay), noted on the
 *  route. Shut off is the grid's to say (navReachable), not the search's: that gives up at its cap, and from far off
 *  the way round a standing ring to its open gate is longer than the cap — so whoever has a way at home, a raider or a
 *  skeleton, searches for it to the end, the grid's whole count of cells (G-03: it was no cap at all), and no more than
 *  ROUTES_PER_FRAME of them in a frame. One per frame: the timer runs down by the frame's `dt` each time it is taken. G-15b · an enemy in
 *  another world (`world`) works his way out on that world's own grid (navgrid.ts's findPathIn): with home's, which has
 *  no cell there, he went straight at his mark through everything standing — measured at The River Landing, a bandit
 *  walked through a Castle Wall to the player behind it. */
export function makePathStep(path: Route, m: Mob, dt: number, siege = false, world: string | null = null) {
  return (tx: number, tz: number) => {
    path.t -= dt;
    const targetMoved = Math.hypot(tx - path.tx, tz - path.tz) > 3;
    // At the end of his way he goes the last bit straight, and as long as nothing stops him he looks for no other: that would
    // lead him out of a stall of the stable again, to the end of the way, and in again.
    const isOnLastBit = path.i > 0 && path.i >= path.pts.length && !path.siege && !path.held?.now;
    if (((path.t <= 0 && !isOnLastBit) || targetMoved) && (world !== null || routes.left-- > 0)) {
      path.t = 0.7 + Math.random() * 0.4;   // desync the herd
      path.tx = tx;
      path.tz = tz;
      const noWay = world === null && !navReachable(m.x, m.z, tx, tz);
      const found = noWay ? null
        : world === null ? findPath(m.x, m.z, tx, tz, HOME_NAV_CELLS) : findPathIn(world, m.x, m.z, tx, tz);
      const shutOut = noWay && siege ? siegeWay(useGameStore.getState(), m.x, m.z, tx, tz, path.ahead) : null;
      path.pts = found ?? shutOut ?? [];
      path.siege = !!shutOut;
      path.noWay = noWay && !shutOut;
      path.i = 0;
    }
    // aim at the next corner if we have one, otherwise straight at the mark — but a siege route's last point, the
    // ground he batters from, is walked to, never passed: shut in the bailey, his mark is behind him, and aiming at it
    // from 1.1 m short turned him back from the gatehouse every time (G-03)
    let aimX = tx;
    let aimZ = tz;
    const pts = path.pts;
    const end = path.siege ? pts.length - 1 : pts.length;
    while (path.i < end
      && Math.hypot(pts[path.i].x - m.x, pts[path.i].z - m.z) < (path.i < end - 2 ? 1.1 : 0.6)) { // (what he goes in by may be narrow)
      path.i++;
    }
    if (path.i < pts.length) {
      aimX = pts[path.i].x;
      aimZ = pts[path.i].z;
    }
    const ad = Math.hypot(aimX - m.x, aimZ - m.z) || 1;
    // round the trees and rocks on the way, which the path does not know (nav/steering.ts)
    const { nx, nz } = steerRound(world, m.x, m.z, (aimX - m.x) / ad, (aimZ - m.z) / ad, tx, tz);
    return { nx, nz };
  };
}

/** how far before him the way has to be open that he turns to (metres) */
const FLANKS_IN = 3;
/** pack flanking (advanced AI): each enemy closes on its own shoulder
 *  of the target — a fixed per-id flank angle that fades to a direct
 *  line inside ~5m, so a group arrives SURROUNDING you
 *  instead of stacking into single file behind the same straight approach.
 *  Only over open ground: on a way round something, or through a gate, the turn led him into the wall beside it. */
export function flank(way: { nx: number; nz: number }, { id, mob: m, world = null }: EnemyData, to: { x: number; z: number }): { nx: number; nz: number } {
  const { nx, nz } = way, d = Math.hypot(to.x - m.x, to.z - m.z);
  const flankA = ((id % 7) / 6 - 0.5) * 1.6 * THREE.MathUtils.clamp((d - 5) / 12, 0, 1);
  if (flankA === 0 || !navOpen(world, m.x, m.z, to.x, to.z)) return way;
  const ca = Math.cos(flankA), sa = Math.sin(flankA), fx = nx * ca - nz * sa, fz = nx * sa + nz * ca;
  return navOpen(world, m.x, m.z, m.x + fx * FLANKS_IN, m.z + fz * FLANKS_IN) ? { nx: fx, nz: fz } : way;
}

/** N79 (requested 2026-07-28): a raider spawned at the road's entry point (the raid trigger,
 *  game/directors/raidDirector.ts) walks in toward the homestead first, routed via the same nav-grid pathing the
 *  chase uses. G-03 · to his own point on his raid's side of home (`approachX/Z`, directors/approach.ts), or with none
 *  to home's middle; and by makePathStep's way, a raider's (`besieger`) searched to the end: a raider whose way in was
 *  longer than the search's cap walked straight on, and since wave 69 the keep's walls stop him. */
export function walkIn(m: Mob, path: Route, dt: number, speed: number, besieger: boolean): void {
  m.state = 'chase';
  const { nx, nz } = makePathStep(path, m, dt, besieger)(m.approachX ?? HOME_X, m.approachZ ?? HOME_Z);
  // his point shut off from him since it was given (a gate shut round it): he walks in as a raider with none does,
  // rather than batter his way to a spot on the grass
  if (path.siege && m.approachX !== undefined) m.approachX = m.approachZ = undefined;
  // Wave 34 (G6.6) · a raider walking in from roadEntry() is exactly
  // the "on the road" case ROAD_SPEED_MULT was made for — the
  // player already gets this boost on the same road, so a raider
  // shouldn't be slower on it just because nobody wired it. The
  // general combat-chase `speed` is deliberately left
  // alone: chasing the player off the road isn't a road-preference
  // scenario.
  const approachSpeed = speed * roadSpeedMult(m.x, m.z);
  m.x += nx * approachSpeed * dt;
  m.z += nz * approachSpeed * dt;
  m.yaw = Math.atan2(-nx, -nz);
}

/** G-03 · how near his own approach point a raider walking in has to come to have walked in */
const APPROACH_REACHED = 2.5;
/** Whether an enemy walking in has done (walkIn), the player `d` off: at his own approach point (G-03), or the player
 *  within the 26 m he notices him at and further out from home's middle than that point — so that a raider makes for
 *  his side of home past a player waiting in the middle of it, but turns on one who meets him on his way; with no
 *  point, the player within 26 m or he within 30 m of home's middle, as every raider's walk in used to end. */
export function walkedIn(m: Mob, d: number): boolean {
  if (m.approachX === undefined || m.approachZ === undefined) return d < 26 || Math.hypot(m.x - HOME_X, m.z - HOME_Z) < 30;
  if (Math.hypot(m.x - m.approachX, m.z - m.approachZ) < APPROACH_REACHED) return true;
  const player = sought();
  return d < 26 && Math.hypot(player.x - HOME_X, player.z - HOME_Z) > Math.hypot(m.approachX - HOME_X, m.approachZ - HOME_Z);
}

/** how far from home's middle the player may be for a raider who sees nobody to go after them (metres): anywhere on the land one
 *  can build on, and a little farther */
const HOMESTEAD = 60;
/** ...and so near the middle he has come to it, if they are farther off, or away from home */
const ABOUT_THE_MIDDLE = 8;
/** What a raider at home makes for who sees nobody to fight, wherever he came in: the player, or while they are not about the
 *  homestead, the middle of that. Null once he is there: he ambles about it. */
export function raidsGoal(m: Mob, player: { x: number; z: number }): { x: number; z: number } | null {
  if (Math.hypot(player.x - HOME_X, player.z - HOME_Z) < HOMESTEAD) return player;
  const at = hearthFor(m.x, m.z);
  return Math.hypot(at.x - m.x, at.z - m.z) > ABOUT_THE_MIDDLE ? at : null;
}

/** broken morale (advanced AI): a badly wounded bandit loses heart and
 *  breaks for the treeline instead of trading blows to the end — no
 *  kill credit, no loot, they just live to raid another day.
 *  Cedric's Siege: the same escape valve is what keeps every Cedric
 *  appearance OTHER than his sanctioned final stand from being able to
 *  permanently kill him — he trades blows for real, then bails, same as
 *  a bandit, rather than needing a bespoke "can't die here" mechanic of
 *  his own. `finalStand` spawns (the camp duel once cedricFinalStandReady)
 *  are excluded — that is the one fight he does not walk away from. */
export function breaksAndRuns(data: EnemyData, path: Route, st: GameState): void {
  const m = data.mob;
  // (G-07 · the health each breaks at is data/enemies.ts's breakPoint, which the lost-raid resolver reads too)
  if (
    data.hp <= breakPoint(data, st.gifts.heartPlus)
    && !m.fleeing && !m.cornered && !m.elevated
    // Wave 58 (H4): an elevated raider never breaks for the treeline —
    // the flight (step.ts) stands him on the ground under him,
    // which would snap a fleeing wall-top raider straight back to
    // ground height. Simplest correct fix: a raider up a ladder
    // fights it out or dies, it does not flee back down one.
  ) {
    m.fleeing = true;
    path.held = undefined; // (what held him up before is nothing to him now)
    if (data.leads) st.notify(`${foeName(data)} is badly hurt and runs for the road. Do not let that one get away!`, true, 'warn');
    else st.notify(`${data.kind === 'cedric' ? 'Cedric the Bull' : data.who ? foeName(data) : 'A bandit'} gives up and runs away!`, false, 'swords');
  }
}

/** How fast a beaten enemy runs (m/s): a coward, and whoever has a horse, faster than the player walks (4), and slower than he
 *  runs (7). */
export const fleesAt = (data: EnemyData): number => (data.mountAsset ? 6 : wayOf(data) === 'coward' ? 5 : 3);
/** how far past the player a fleeing enemy with nothing of the player's on him is gone (flee; step.ts) */
export const FLEE_GONE = 44;

/** how far before him it has to be open for him to run straight on, and how near the spot he makes for he has got there (metres) */
const RUNS_ON = 3, IS_OUT = 2;
/** for so long he may get no farther before he looks for another way, and on that before he gives up running (seconds) */
const LOOKS_ROUND = 0.5, GIVES_UP = 2;
/** the directions he looks for a way out in: straight on first, then ever farther to either side */
const WAYS_OUT = Array.from({ length: 16 }, (_, k) => Math.ceil(k / 2) * (k % 2 ? 1 : -1) * (Math.PI / 8));

/** Where a beaten enemy can run to, out of the player's sight and away: the spot FLEE_GONE from the player that lies the
 *  least to the side of straight on and that a way leads to, through a gate or round a wall. Null: there is none. */
function wayOut({ mob: m, world = null }: EnemyData): { x: number; z: number } | null {
  const player = sought(), on = Math.atan2(m.z - player.z, m.x - player.x), far = FLEE_GONE + IS_OUT;
  for (const by of WAYS_OUT) {
    const to = { x: player.x + Math.cos(on + by) * far, z: player.z + Math.sin(on + by) * far };
    if (navReachableIn(world, m.x, m.z, to.x, to.z)) return to;
  }
  return null;
}

/** The flight: away from the player at a run, and round what stands in his way. True once he is FLEE_GONE from the player:
 *  he is gone. One who is shut in with the player has nowhere to run: he turns, and fights on to the end (`cornered`). But
 *  who is out of the player's reach by then is gone as well (out in another world the grid ends, and he does not see what he
 *  runs into); and Cedric gets away wherever he is: he is not to fall before his last stand. */
export function flee(data: EnemyData, path: Route, dt: number): boolean {
  const m = data.mob, world = data.world ?? null;
  m.state = 'chase'; // run animation
  const player = sought(), dx = m.x - player.x, dz = m.z - player.z, away = Math.hypot(dx, dz) || 1;
  const held = path.held ? heldFor(path.held) : 0;
  let nx = dx / away, nz = dz / away, isCornered = !!path.out && held > GIVES_UP;
  if (path.out && Math.hypot(path.out.x - m.x, path.out.z - m.z) < IS_OUT) path.out = undefined;
  if (!path.out && (held > LOOKS_ROUND || !navOpen(world, m.x, m.z, m.x + nx * RUNS_ON, m.z + nz * RUNS_ON))) {
    path.out = wayOut(data) ?? undefined;
    isCornered ||= !path.out;
  }
  if (isCornered) {
    if (data.kind === 'cedric' || away > NOTICE) return true;
    m.fleeing = false;
    m.cornered = true;
    path.out = undefined;
    path.t = 0;
    return false;
  }
  if (path.out) ({ nx, nz } = makePathStep(path, m, dt, false, world)(path.out.x, path.out.z));
  const pace = fleesAt(data);
  m.x += nx * pace * dt;
  m.z += nz * pace * dt;
  m.yaw = Math.atan2(-nx, -nz);
  return away > FLEE_GONE;
}

/** G-06 · how far in from the world's edge (WORLD_HALF) a raider running off the map is gone; he runs for a point a
 *  little further out (roadExit), so that he always crosses it */
const EDGE_GONE = 4;
const EXIT_IN = 2;

/** G-06 · where the road runs off the map: on from its entry (roadEntry) the way it leaves (roadEntryOut) to the
 *  world's edge */
export function roadExit(): { x: number; z: number } {
  const e = roadEntry();
  const o = roadEntryOut();
  const edge = WORLD_HALF - EXIT_IN;
  const to = (p: number, u: number) => (u === 0 ? Infinity : ((u > 0 ? edge : -edge) - p) / u);
  const t = Math.min(to(e.x, o.x), to(e.z, o.z));
  return { x: e.x + o.x * t, z: e.z + o.z * t };
}

/** G-06 · A raider's flight at home: by a way (makePathStep's, a raider's — shut in, a siege way out to batter: the
 *  frame does the battering) to the road's entry, and on along the road off the map (roadExit) — never straight away
 *  from the player, which ran one shut in the keep against its wall for good, and never gone by the player's distance
 *  alone, so that a thief can always be run down. The way out is worked out first, every frame of the flight, and
 *  `out` says whether the route he holds is it: a raider who breaks while battering his way IN still holds that siege
 *  way until his way out is worked out (his route's own target, ROUTES_PER_FRAME spent), and battering on it, he broke
 *  the gate open as he fled. Then `run` takes the step, and says whether he has reached the world's edge, where he is
 *  gone. */
export function escape(data: EnemyData, path: Route, dt: number): { out: boolean; run: () => boolean } {
  const m = data.mob, pace = fleesAt(data);
  m.state = 'chase'; // run animation
  const entry = roadEntry();
  if (!m.pastEntry && Math.hypot(m.x - entry.x, m.z - entry.z) < APPROACH_REACHED) m.pastEntry = true;
  const to = m.pastEntry ? roadExit() : entry;
  const { nx, nz } = makePathStep(path, m, dt, true)(to.x, to.z);
  return {
    out: path.tx === to.x && path.tz === to.z,
    run: () => {
      m.x += nx * pace * dt;
      m.z += nz * pace * dt;
      m.yaw = Math.atan2(-nx, -nz);
      return Math.max(Math.abs(m.x), Math.abs(m.z)) >= WORLD_HALF - EDGE_GONE;
    },
  };
}

/** how near an enemy notices the player */
const NOTICE = 26;
/** F-19 · how near one sent at a claimed plot does: he makes for the flag past a player further off, or leaves it for him
 *  no further than this — so that the plot has to be defended at the plot */
const PLOT_NOTICE = 10;
/** F-19 · how far from the flag he has left it and makes for it again (inside either fight's reach of the plot, 7 and
 *  9 m), and how far his amble about it takes him before he turns back to it */
const PLOT_HELD = 5;
const PLOT_AMBLE = 3;

/** How near an enemy notices the player: F-19 · a plot's raider struck, as near as any. */
export function noticesWithin(data: EnemyData): number {
  return data.mob.plot && data.hp >= data.maxHp ? PLOT_NOTICE : NOTICE;
}

/** F-19 · the claimed flag a raider sent at a plot has still to come to (or come back to) and how far off it is; null for
 *  one who is at it, and for every other enemy */
export function plotToReach(m: Mob): { x: number; z: number; d: number } | null {
  if (!m.plot) return null;
  const d = Math.hypot(m.plot.x - m.x, m.plot.z - m.z);
  return d > PLOT_HELD ? { ...m.plot, d } : null;
}

/** nothing to fight: a slow amble, a new heading every 2–6 s — F-19: at a claimed flag he was sent at, about the flag */
export function wander(m: Mob, dt: number): void {
  m.state = 'wander';
  m.wanderT -= dt;
  if (m.plot && Math.hypot(m.plot.x - m.x, m.plot.z - m.z) > PLOT_AMBLE) {
    m.wanderT = 2;
    m.yaw = Math.atan2(m.x - m.plot.x, m.z - m.plot.z);
  }
  if (m.wanderT <= 0) {
    m.wanderT = 2 + Math.random() * 4;
    m.yaw = Math.random() * Math.PI * 2;
  }
  m.x += -Math.sin(m.yaw) * 0.7 * dt;
  m.z += -Math.cos(m.yaw) * 0.7 * dt;
}

/** He stands where he is and looks to a spot, ready for whoever comes out there. */
export function lieInWait(m: Mob, dt: number, { x, z }: { x: number; z: number }): void {
  m.state = 'wander';
  m.attackCd = Math.max(0.4, m.attackCd - dt);
  m.yaw = Math.atan2(m.x - x, m.z - z);
}

/** pack separation (AI wave 2): shoulder apart from packmates so a
 *  group closes as a line, not a single stacked column. Whether one was. */
export function shoulderApart(data: EnemyData): boolean {
  const m = data.mob;
  let isShoved = false;
  for (const o of foesIn(data.world)) {
    if (o.id === data.id || o.mob.state === 'dying') continue;
    const sx = m.x - o.mob.x;
    const sz = m.z - o.mob.z;
    const sd = Math.hypot(sx, sz);
    if (sd > 0.001 && sd < 1.1) {
      m.x += (sx / sd) * (1.1 - sd) * 0.5;
      m.z += (sz / sd) * (1.1 - sd) * 0.5;
      isShoved = true;
    }
  }
  return isShoved;
}

/** Out of the pond and the player's own waterways, and inside the world's edge — home-only geography (the frame
 *  asks this only of an enemy at home). */
export function keepToLand(m: Mob): void {
  // (this is what makes a moat a moat: raiders walk in by the road, and a cut across their approach turns them)
  const { x, z } = onTheBank(m.x, m.z);
  m.x = THREE.MathUtils.clamp(x, -WORLD_HALF + 2, WORLD_HALF - 2);
  m.z = THREE.MathUtils.clamp(z, -WORLD_HALF + 2, WORLD_HALF - 2);
}

