// How a guard gets up to his post on a tower or a castle's wall, and down again: from the ground behind it straight up, over
// the parapet there if there is one, and along the walk to where he stands. Worked out from what is solid there (solids.ts),
// so that he goes through no stone, and round whatever the player has built against the wall. He never climbs on the side
// that he looks out to: that is where the foes are.
import { memoEach, memoFor } from '@/lib/memo';
import { yawTo } from './facing';
import { groundVersion, homeGroundY } from './ground';
import { GUARD, type Posted } from './data/posts';
import { levelRound, roomFor, topUnder, within, type Solid } from './solidGeometry';
import { areAsBefore, solidsBy, solidsIn, standingSolids } from './solids';
import { onTheBank, waterworks } from './waterworks';

export interface Corner { readonly x: number; readonly y: number; readonly z: number }
export interface WayUp {
  /** from the ground to the post */
  readonly corners: readonly Corner[];
  /** which of them is the first on the walk: up to there he climbs */
  readonly walk: number;
  /** how far along the way each corner is, and how long it is (metres) */
  readonly at: readonly number[];
  readonly long: number;
}

/** how far from the post a way is looked for, and in what steps (metres) */
const LOOK = 6, STEP = 0.1;
/** over a parapet that is higher than this nobody climbs, or one that is thicker (metres) */
const OVER = 1.25, THICK = 1.6;
/** how far before the middle of whoever climbs it his ladder stands, and how far it stands out over what he climbs over
 *  (metres) */
const LADDER_BEFORE = 0.26, LADDER_OVER = 0.35;
/** what is lower than this over the ground is no post one has to climb to (metres) */
const HIGH = 1;
/** a way behind him, to his right, to his left and before him, in steps */
const WAYS = [[0, 1], [1, 0], [-1, 0], [0, -1]] as const;

/** The way along `corners`, of which so many, up to the first on the walk, are climbed. */
export function wayOf(corners: readonly Corner[], walk: number): WayUp {
  const at = [0];
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1], b = corners[i];
    at.push(at[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  return { corners, walk, at, long: at[at.length - 1] };
}

/** where on the ground a way may begin */
export type Place = (x: number, z: number) => boolean;

/** a spot on the walk, so many steps to the right of the post and behind it, and the one that is next on the way to it */
interface Spot { i: number; j: number; to: Spot | null }

/** Down from the nearest edge of the walk where one can get down, on dry ground at the first of `places` where there is such an
 *  edge. If there is none at all, straight up through whatever there is. */
function find(post: Posted, solids: readonly Solid[], places: readonly Place[]): WayUp {
  const sin = Math.sin(post.yaw), cos = Math.cos(post.yaw), { r, tall, step } = GUARD, { y } = post;
  const trees = standingSolids(null).filter((t) => Math.hypot(t.x - post.x, t.z - post.z) < LOOK + t.r);
  const spot = (i: number, j: number): Corner => ({ x: post.x + (i * cos + j * sin) * STEP, y, z: post.z + (j * cos - i * sin) * STEP });
  const onTheWalk = ({ x, z }: Corner) => levelRound(solids, x, z, y, r) && roomFor(solids, [], x, z, { r, low: y + step, high: y + tall });

  /** ...from there over the edge that is that way, if one can: down to the ground, and what one has to get over */
  const overTheEdge = ({ i, j }: Spot, [di, dj]: typeof WAYS[number], isThere: Place): { out: Corner; foot: number; sill: number } | null => {
    let sill = 0;
    for (let k = 1; k * STEP <= THICK; k++) {
      const out = spot(i + di * k, j + dj * k), ground = homeGroundY(out.x, out.z);
      // (under a roof one gets over it too, if there is room)
      sill = Math.max(sill, topUnder(solids, out.x, out.z, 0, y + OVER) - y);
      if (!roomFor(solids, [], out.x, out.z, { r: 0, low: y + sill, high: y + sill + tall })) return null;
      const foot = Math.max(ground, topUnder(solids, out.x, out.z, 0, ground + step));
      if (y - foot >= HIGH && isThere(out.x, out.z) && !onTheBank(out.x, out.z).moved
        && roomFor(solids, trees, out.x, out.z, { r, low: foot + step, high: y + sill + tall })) return { out, foot, sill };
    }
    return null;
  };

  const from = (isThere: Place): WayUp | null => {
    const queue: Spot[] = [{ i: 0, j: 0, to: null }], known = new Set(['0 0']);
    for (const here of queue) {
      for (const way of WAYS) {
        const i = here.i + way[0], j = here.j + way[1], key = `${i} ${j}`;
        if (known.has(key) || Math.max(Math.abs(i), Math.abs(j)) * STEP > LOOK) continue;
        if (onTheWalk(spot(i, j))) {
          known.add(key);
          queue.push({ i, j, to: here });
          continue;
        }
        const down = way !== WAYS[3] && overTheEdge(here, way, isThere);
        if (!down) continue;
        const along: Spot[] = [];
        for (let s: Spot | null = here; s; s = s.to) along.push(s);
        const turns = along.filter((s, n) => {
          const before = along[n - 1], after = along[n + 1];
          return !before || !after || before.i - s.i !== s.i - after.i || before.j - s.j !== s.j - after.j;
        }).map((s) => spot(s.i, s.j));
        const { out, foot, sill } = down, over = y + sill;
        return wayOf([{ ...out, y: foot }, { ...out, y: over }, ...(sill ? [{ ...turns[0], y: over }] : []), ...turns], sill ? 3 : 2);
      }
    }
    return null;
  };
  for (const isThere of places) {
    const way = from(isThere);
    if (way) return way;
  }
  return wayOf([{ x: post.x, y: homeGroundY(post.x, post.z), z: post.z }, post], 1);
}

/** the ways found, each as long as neither the land with its waterways nor anything solid near it is any different */
const found = new Map<string, { all: readonly Solid[]; near: readonly Solid[]; land: string; way: WayUp }>();

/** The way up to a post at home, from the first of `places` where there is one. */
export function wayUpTo(post: Posted, places: readonly Place[]): WayUp {
  const key = `${post.x} ${post.y} ${post.z} ${post.yaw}`, last = found.get(key), all = solidsBy(null, post.x, post.z), land = `${groundVersion()} ${waterworks.rev}`;
  if (last?.all === all && last.land === land) return last.way;
  const near = within(solidsIn(null), post.x, post.z, LOOK + THICK), same = last?.land === land && areAsBefore(near, last.near);
  const way = same ? last.way : find(post, near, places);
  found.set(key, { all, near, land, way });
  return way;
}

const further = memoFor((way: WayUp) => memoEach((key: string): WayUp => {
  const [x, y, z] = key.split(' ').map(Number), end = way.corners[way.corners.length - 1];
  return end.x === x && end.y === y && end.z === z ? way : wayOf([...way.corners, { x, y, z }], way.walk);
}));
/** ...and on along the walk to another spot of the same post, or of one beside it, which there is nothing before. */
export const onTo = (way: WayUp, { x, y, z }: Corner): WayUp => further(way)(`${x} ${y} ${z}`);

/** a ladder: where its foot is, how high it is, and which way somebody looks who climbs it */
export interface Ladder extends Corner { height: number; yaw: number }
/** The ladder that stands at the foot of a way up. Null if that goes straight up under the post. */
export function ladderOf({ corners, walk }: WayUp): Ladder | null {
  const [foot, over] = corners, on = corners[walk], far = Math.hypot(on.x - foot.x, on.z - foot.z);
  if (far < STEP) return null;
  const part = LADDER_BEFORE / far;
  return {
    x: foot.x + (on.x - foot.x) * part, y: foot.y, z: foot.z + (on.z - foot.z) * part, height: over.y + LADDER_OVER - foot.y, yaw: yawTo(foot, on),
  };
}

/** Where somebody is who has come `gone` metres up the way, whether he climbs there, and which way he looks as he does: at
 *  the wall while he climbs, up or down, and on the walk to where he goes. */
export function onTheWay({ corners, walk, at }: WayUp, gone: number, up: boolean): Corner & { climbs: boolean; yaw: number | null } {
  let i = 1;
  while (i < corners.length - 1 && at[i] < gone) i++;
  const a = corners[i - 1], b = corners[i], t = Math.min(1, Math.max(0, (gone - at[i - 1]) / (at[i] - at[i - 1] || 1))), climbs = i <= walk;
  const [from, to] = climbs ? [corners[0], corners[walk]] : up ? [a, b] : [b, a];
  return {
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    climbs, yaw: Math.hypot(to.x - from.x, to.z - from.z) > STEP / 2 ? yawTo(from, to) : null,
  };
}

/** whether what the way leads up to still stands under whoever is on it */
export function stillStands({ corners }: WayUp): boolean {
  const { x, y, z } = corners[corners.length - 1];
  return topUnder(solidsBy(null, x, z), x, z, 0, y + STEP) > y - STEP;
}
