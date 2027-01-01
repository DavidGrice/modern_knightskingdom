// A guard's comings and goings between the ground and a post up on a wall or a tower, one frame at a time: he walks to the
// foot of the way up (wayUp.ts), climbs it, and is up there until he is wanted on the ground, when he comes down the same way.
// While he is on his way he does nothing else. Whether he belongs up there is for whoever moves him to say (Defenders.tsx).
import type { DefenderState } from './defenders';
import { yawTo } from './facing';
import { homeGroundY } from './ground';
import { headFor } from './navgrid';
import { ladderOf, onTheWay, onTo, stillStands, wayUpTo, type Corner, type Ladder, type WayUp } from './wayUp';
import { BUILDABLE_BY_ID, standsAt } from './data/buildables';
import { postOn, type Posted, type Spot } from './data/posts';
import { stationAt, stationsOn } from './data/stations';
import { KEEP_SITE_ID, siteById, siteCovers, sitePost } from './sites/sites';
import type { GameState } from './store/gameStore';
import { isBuilt, type Villager } from './types';
import { guardsHome } from './data/villagers';

/** how fast he climbs (metres a second) */
const CLIMB = 2;
/** straight to the foot of the way once he is so near it: the walkers' grid has no cells so close to a wall (metres) */
const NEAR = 2.5;
/** two spots on one floor are no farther apart than this, up or to the side: he steps from one to the other (metres) */
const SAME_FLOOR = { up: 0.2, aside: 3 };
/** whom raiders on the ground do not reach any more: he is so far up over it (metres) */
const OUT_OF_REACH = 1;
/** no distance worth another step (metres) */
const HAIR = 1e-3;

const topOf = ({ corners }: WayUp): Corner => corners[corners.length - 1];

type Homestead = Pick<GameState, 'keep' | 'buildings'>;

/** a post up on something of the homestead's: where he stands there, where one stands a step back from the parapet, and the
 *  tower that it is on (null: the castle's wall) */
export interface PostUp { at: Posted; back: Posted; tower: { x: number; z: number } | null }

function postUp(of: (spot: Spot, nth?: number) => Posted | null, tower: PostUp['tower'], spot: Spot, nth = 0): PostUp | null {
  // (whoever of them it is, they all go up by the same way, and from there along the walk to their own places)
  const at = of(spot, nth), back = of('blade');
  return at && back && { at, back, tower };
}

const theCastle = ({ keep }: Pick<GameState, 'keep'>) => siteById({ keep, sites: [] }, KEEP_SITE_ID);
/** the socket of the castle that a guard is stationed at, if he is */
export const socketOf = ({ stationId }: Pick<Villager, 'stationId'>): string | null => (
  stationId?.startsWith('keep:') ? stationId.slice(5) : null
);

/** How many of the player's guards are stationed where he is and come before him: each of them has a place of his own there. */
export function comesAfter(villagers: readonly Villager[], { id, stationId }: Pick<Villager, 'id' | 'stationId'>): number {
  const there = stationId ? villagers.filter((v) => v.job === 'defender' && v.stationId === stationId) : [];
  return Math.max(0, there.findIndex((v) => v.id === id));
}

/** The post that a guard has up on a tower or the castle's wall, once that is finished and as long as it stands: beside the
 *  `nth` others who were stationed there before him. Null if his station is on the ground, or there is no more room up there:
 *  then he keeps watch at the foot of it. */
export function guardsPost(st: Homestead, guard: Pick<Villager, 'stationId' | 'loadout'>, nth = 0): PostUp | null {
  const spot = guard.loadout === 'bow' ? 'bow' : 'blade', socket = socketOf(guard);
  if (socket) {
    const castle = theCastle(st);
    return castle && postUp((s, n) => sitePost(castle, socket, s, n), null, spot, nth);
  }
  const station = guard.stationId ? stationAt(guard.stationId) : null, tower = station && st.buildings.find((b) => b.id === station.building);
  if (!tower || !isBuilt(tower) || !stationsOn(tower).some(({ id }) => id === guard.stationId)) return null;
  const stand = standsAt(tower);
  return postUp((s, n) => postOn(tower.type, stand, s, station.side, n), stand, spot, nth);
}

/** a tower often stands in a line of walls: what is farther behind its middle than this is on their inner side (metres) */
const BEHIND = 1.2;
/** The way up to a post: at the castle's from inside of its walls, at a tower's from behind it, or if there is no room there
 *  from beside it. It is the same for everybody who is posted there, up to the last step. */
export function wayTo(st: Pick<GameState, 'keep'>, { at, back, tower }: PostUp): WayUp {
  const castle = tower ? null : theCastle(st), sin = Math.sin(back.yaw), cos = Math.cos(back.yaw);
  return onTo(wayUpTo(back, tower
    ? [(x, z) => (x - tower.x) * sin + (z - tower.z) * cos > BEHIND, () => true]
    : [(x, z) => !!castle && siteCovers(castle, x, z)]), at);
}

/** The way up to a raider who has climbed the castle's wall, to where one stands on it with a blade; null if he is on none. */
export function wayToRaider(st: Pick<GameState, 'keep'>, { elevated, ladderSocketId }: { elevated?: boolean; ladderSocketId?: string }): WayUp | null {
  const castle = elevated && ladderSocketId ? theCastle(st) : null;
  const post = castle && postUp((s) => sitePost(castle, ladderSocketId!, s), null, 'blade');
  return post && wayTo(st, post);
}

/** a ladder at a guard's post, where one gets by it, and what that is a part of; `foot` is where one stands who climbs it */
export interface PostLadder extends Ladder { id: string; foot: Corner; top: Corner; what: string }

/** The ladders of all the posts up on something that have a guard, one for each: he climbs up and down there, and so can the
 *  player (interaction/findTarget.ts). */
export function postLadders(st: Homestead & Pick<GameState, 'villagers'>): PostLadder[] {
  const all = new Map<string, PostLadder>();
  for (const guard of st.villagers) {
    const id = guardsHome(guard) && guard.stationId, post = id && !all.has(id) && guardsPost(st, guard);
    const way = post && wayTo(st, post), ladder = way && ladderOf(way);
    if (ladder) {
      all.set(id, { ...ladder, id, foot: way.corners[0], top: way.corners[way.walk], what: post.tower ? BUILDABLE_BY_ID[st.buildings.find((b) => b.id === stationAt(id).building)!.type].name : 'wall walk' });
    }
  }
  return [...all.values()];
}

/** whether he is all the way up */
export const isUpThere = ({ climb }: DefenderState): boolean => !!climb && climb.gone >= climb.way.long;
/** whether he is part of the way up, or down */
export const isBetween = (ds: DefenderState): boolean => !!ds.climb && !isUpThere(ds);
/** whether a way leads to the floor that he is up on, or on his way to or from */
export const leadsHere = (way: WayUp, ds: DefenderState): boolean => {
  const to = topOf(way), at = topOf(ds.climb!.way);
  return Math.abs(to.y - at.y) <= SAME_FLOOR.up && Math.hypot(to.x - at.x, to.z - at.z) <= SAME_FLOOR.aside;
};

/** At the start of a frame. Whoever was not there before is on his post, if it is one that he would have to climb to (`way`).
 *  And whoever had the wall he is up on taken from under him is on nothing now: he comes down to the ground (walking.ts). */
export function findHisFeet(ds: DefenderState, way: WayUp | null): void {
  const ground = homeGroundY(ds.x, ds.z);
  if (ds.climb === undefined) {
    ds.climb = way && { way, gone: way.long };
    if (way) ({ x: ds.x, y: ds.y, z: ds.z } = topOf(way));
    else {
      ds.y = ground;
      ds.lift = 0;
    }
  } else if (ds.climb && !stillStands(ds.climb.way)) {
    ds.climb = null;
    ds.lift = Math.max(0, ds.y - ground);
  }
  ds.elevated = !!ds.climb && ds.y > ground + OUT_OF_REACH;
}

/** what he is doing who is on his way: which way he looks (null: wherever he did), and whether he climbs or walks */
export interface Passing { yaw: number | null; climbs: boolean }

/** Takes him `dt` seconds farther up `way`, or if there is none for him to be up, down from wherever he is; on foot he goes at
 *  `pace` metres a second, the way that `heads` says. Null if he is there already: up at the end of it, or on the ground. */
export function pass(ds: DefenderState, way: WayUp | null, pace: number, dt: number, heads = headFor): Passing | null {
  const { climb } = ds;
  if (climb) {
    const up = !!way && leadsHere(way, ds);
    if (isUpThere(ds)) {
      if (up) {
        climb.way = way;
        climb.gone = way.long;
        return null;
      }
      // first to where the way down leads off
      const top = topOf(climb.way), far = Math.hypot(top.x - ds.x, top.z - ds.z), part = Math.min(1, (pace * dt) / (far || 1));
      if (far > HAIR) {
        const yaw = yawTo(ds, top);
        ds.x += (top.x - ds.x) * part;
        ds.z += (top.z - ds.z) * part;
        return { yaw, climbs: false };
      }
    }
    climb.gone = Math.min(climb.way.long, climb.gone + (up ? CLIMB : -CLIMB) * dt);
    const at = onTheWay(climb.way, Math.max(0, climb.gone), up);
    ({ x: ds.x, y: ds.y, z: ds.z } = at);
    if (climb.gone <= 0) {
      ds.climb = null;
      ds.lift = Math.max(0, ds.y - homeGroundY(ds.x, ds.z));
    }
    return at;
  }
  if (!way) return null;
  const [foot] = way.corners, far = Math.hypot(foot.x - ds.x, foot.z - ds.z), step = pace * dt;
  if (far <= Math.max(step, HAIR)) {
    ({ x: ds.x, y: ds.y, z: ds.z } = foot);
    ds.climb = { way, gone: 0 };
    return { yaw: null, climbs: true };
  }
  const { nx, nz } = far <= NEAR ? { nx: (foot.x - ds.x) / far, nz: (foot.z - ds.z) / far } : heads(ds, foot.x, foot.z, dt);
  ds.x += nx * step;
  ds.z += nz * step;
  return { yaw: Math.atan2(-nx, -nz), climbs: false };
}
