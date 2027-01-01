// What a villager does by themselves, while their Agent (src/ai) has nothing for them: one frame at a time, for the
// figure that is drawn (components/world/Villagers.tsx).
//
// A newcomer comes up the road. Whoever has a trade goes out to the work and home with the load, in step with the timer
// that pays for it (villagerSlice.ts's tickVillagers). A builder goes to the site that waits. Whoever has no trade calls
// at the pond in the morning, the stall at noon and the fire from sundown on. When the day's work is done everybody comes
// to the fire, until it is time for bed (ai/actions/sleep.ts). And whoever has nowhere to be strolls about home.
//
// All of it in the world they live in, never at what stands in another: worlds lie kilometres apart in one space.
import { roadSpeedMult } from './data/road';
import { tripDone } from './data/trips';
import { isWorkingHours, JOB_NODE_KIND, settlementAnchor, strollPoint } from './data/villagers';
import { POND } from './data/world';
import { worldEnv } from './env';
import { seatByFire } from './fireside';
import { navOpen, navSteer, type NavAgent } from './navgrid';
import { buildersWork } from './builders';
import { bestStore } from './storage';
import { useGameStore } from './store/gameStore';
import { inWorld, isBuilt, isHome, type PlacedBuilding, type Villager } from './types';
import { villagerMobs } from './villagerMobs';
import { waterAt } from './waterworks';
import { hashId } from '@/lib/rng';
import { wrapAngle } from '@/lib/math';

interface Spot { x: number; z: number }

const REST = 'anim_r_restpose';
const WALK = 'anim_c_walk';
const WORK = 'anim_g_swordswish';

/** somebody on their own two feet */
export interface Walker extends NavAgent {
  /** the way they look (game/facing.ts) */
  yaw: number;
  /** where their stroll takes them, and how long they stand about before the next (seconds) */
  tx: number;
  tz: number;
  pause: number;
  /** their own place in the ring round the pond or the stall */
  seat: number;
  /** how far over the bare ground they stand (game/walking.ts) */
  lift?: number;
}

export function newWalker(v: Villager, home: Spot): Walker {
  const h = hashId(v.id);
  const seat = (h % 360) * (Math.PI / 180);
  return { id: v.id, own: true, region: v.world ?? null, x: home.x, z: home.z, tx: home.x, tz: home.z, pause: h % 7, yaw: seat, seat };
}

function turn(w: Walker, dx: number, dz: number, rate: number, dt: number): void {
  w.yaw += wrapAngle(Math.atan2(-dx, -dz) - w.yaw) * Math.min(1, dt * rate);
}

/** a step along `way`, looking where they go; the roads that quicken it are the homestead's */
function walk(w: Walker, way: { nx: number; nz: number }, pace: number, dt: number): string {
  if (!way.nx && !way.nz) return REST; // (there is no way just now: navSteer)
  const speed = w.region ? pace : pace * roadSpeedMult(w.x, w.z);
  w.x += way.nx * speed * dt;
  w.z += way.nz * speed * dt;
  turn(w, way.nx, way.nz, 3, dt);
  return WALK;
}

type Game = ReturnType<typeof useGameStore.getState>;

const standing = (v: Villager, type: string, st: Game): PlacedBuilding | null =>
  st.buildings.find((b) => b.type === type && isBuilt(b) && inWorld(b, v.world)) ?? null;

/** where their trade is plied: the nearest tree, rock, herb or fishing spot to their home, the farm bed or the stall; null
 *  for a trade without such a place, and with none left standing */
function worksite(v: Villager, home: Spot, st: Game): Spot | null {
  if (v.job === 'farmer') return standing(v, 'farmplot', st);
  if (v.job === 'merchant') return standing(v, 'market_stall', st);
  const kind = JOB_NODE_KIND[v.job];
  if (!kind) return null;
  let at: Spot | null = null;
  let nearest = Infinity;
  for (const n of st.nodes) {
    if (n.kind !== kind || n.respawnAt || !inWorld(n, v.world)) continue;
    const d = Math.hypot(n.x - home.x, n.z - home.z);
    if (d < nearest) { nearest = d; at = n; }
  }
  return at;
}

/** what a builder works at */
const siteFor = (v: Villager, st: Game): Spot | null => buildersWork(st, v.world ?? null);

/** Whether somebody stays at their work in the rain: a merchant has the stall's awning, and the walls go up only as long as
 *  a builder stands at them. */
export function worksInRain(v: Villager, st: Game): boolean {
  if (!isWorkingHours(worldEnv.time)) return false;
  return !!(v.job === 'merchant' ? standing(v, 'market_stall', st) : v.job === 'builder' && siteFor(v, st));
}

/** Where somebody without work just now is to be found at this hour, and what they look at there. The mornings and noons are
 *  for those who have no trade at all, who are also the first at the fire. */
function gathering(v: Villager, w: Walker, st: Game): { at: Spot; about: Spot } | null {
  const t = worldEnv.time, idle = v.job === 'idle';
  const fire = !isWorkingHours(t) || (idle && t > 0.72) ? standing(v, 'campfire', st) : null;
  if (fire) {
    const at = seatByFire(v, fire, st);
    return at && { at, about: fire };
  }
  if (!idle) return null;
  const pond = t > 0.28 && t < 0.4 && isHome(v), about = pond ? POND : t > 0.44 && t < 0.56 ? standing(v, 'market_stall', st) : null;
  if (!about) return null;
  const ring = pond ? POND.radius + 1.6 : 1.8, at = { x: about.x + Math.cos(w.seat) * ring, z: about.z + Math.sin(w.seat) * ring };
  return waterAt(at.x, at.z, 0.6) ? null : { at, about }; // (the pond's ring runs close along the water)
}

/** One frame of it: moves the walker, and returns the clip it looks like (null: whichever is playing). */
export function routine(v: Villager, w: Walker, home: Spot, dt: number): string | null {
  const st = useGameStore.getState();

  // a newcomer, until they are at the door: nobody still on the road has work or a bed to go to
  const mob = villagerMobs[v.id];
  if (mob?.arriving) {
    if (Math.hypot(w.x - mob.x, w.z - mob.z) > 6) { w.x = mob.x; w.z = mob.z; } // set down on the road (arriveByRoad)
    const way = navSteer(w, home.x, home.z, dt);
    if (way.dist >= 1.2) return walk(w, way, 1.25, dt);
    mob.arriving = false;
    return null;
  }

  // to the work for the first seven tenths of a trip, home with the load for the rest; a merchant keeps the stall
  const working = isWorkingHours(worldEnv.time), work = working ? worksite(v, home, st) : null;
  if (work) {
    const hauling = v.job !== 'merchant' && tripDone(v, st, st.villagerProgress[v.id]) >= 0.7;
    const to = hauling ? bestStore(st.buildings, (b) => inWorld(b, v.world)) ?? settlementAnchor(v.world, st.claimedWorlds) : work;
    const way = navSteer(w, to.x, to.z, dt);
    if (way.dist >= 1.7) return walk(w, way, hauling ? 0.95 : 1.1, dt); // a full sack slows the stride
    turn(w, way.nx, way.nz, 3, dt);
    return hauling ? REST : WORK;
  }

  const site = working && v.job === 'builder' ? siteFor(v, st) : null;
  if (site) {
    const way = navSteer(w, site.x, site.z, dt);
    if (way.dist >= 1.8) return walk(w, way, 1.1, dt);
    turn(w, way.nx, way.nz, 3, dt);
    return WORK;
  }

  const spot = gathering(v, w, st);
  if (spot) {
    const way = navSteer(w, spot.at.x, spot.at.z, dt);
    if (way.isShut && way.dist >= 0.5) return REST; // (nobody is let through a wall for company)
    if (way.dist >= 0.5) return walk(w, way, 0.9, dt);
    turn(w, spot.about.x - w.x, spot.about.z - w.z, 2, dt);
    return REST;
  }

  if (w.pause > 0) {
    w.pause -= dt;
    return REST;
  }
  const way = navSteer(w, w.tx, w.tz, dt);
  if (way.isShut) { w.tx = w.x; w.tz = w.z; } // (nor for a stroll: they think of another)
  if (way.dist >= 0.4) return walk(w, way, 0.85, dt);
  w.pause = 5 + Math.random() * 9;
  const to = strollPoint(v, st.claimedWorlds);
  // not into the water, nor onto a table or into a house, which have no way to them. They stay for
  // another pause instead
  if (!waterAt(to.x, to.z, 0.6) && navOpen(v.world ?? null, to.x, to.z, to.x, to.z)) { w.tx = to.x; w.tz = to.z; }
  return null;
}
