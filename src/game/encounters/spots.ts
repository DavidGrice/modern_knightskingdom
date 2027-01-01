// Where there is room for something to happen: on or beside a way, on ground one can stand on and get to, and not before the
// player's eyes. Nobody comes out of thin air while one looks.
import { aabbOverlapCenterHalf } from '@/lib/geometry';
import { insideWalls } from '../fort';
import { getMountedRegion, onGround, visitedValley } from '../ground';
import { getNavGridOrNull, inSight, navBlocked } from '../navgrid';
import { playerState } from '../playerState';
import { CULTIVATED_PLOTS } from '../data/cultivatedPlots';
import { GROUNDS } from '../data/grounds';
import { ROAD_HALF_WIDTH } from '../data/road';
import { BROOK, POND } from '../data/world';
import { countryY, WATER } from '../realm/country';
import { farFromAll } from '../realm/plan';
import { standingSolids } from '../solids';
import { waterAt } from '../waterworks';
import { alongWay, fromAnyWay, lengthOf, waysIn } from './ways';
import type { Berth, Spot } from './types';

/** metres between two spots looked at along a way */
const STEP = 6;
/** tries at a spot in open country, where no way comes by */
const TRIES = 40;
/** further off than this somebody may turn up in full view: a speck on the road */
const FAR = 62;

/** metres from the edge of water at home to where somebody would stand */
const BANK = 1;
/** whether a spot of the open country is some way off from its water and from every place that is none of it */
const isDry = (x: number, z: number): boolean => farFromAll(x, z) > 6 && countryY(x, z) > WATER + 0.35;

export const away = (a: Spot, b: Spot = playerState): number => Math.hypot(a.x - b.x, a.z - b.z);

/** who is on their way out of it is gone as soon as nobody sees it, so far off at the least (metres) */
export const GONE_FROM = 24;
/** whether nobody would notice if what is there were gone */
export const canGo = (world: string | null, at: Spot): boolean => away(at) > GONE_FROM && unseen(world, at);

/** whether somebody can stand at (x, z), and the player get to them */
export function standable(world: string | null, { x, z }: Spot): boolean {
  // (of the water at home, the pond and what was dug, the walkers' grid knows nothing)
  if (world === null) return isDry(x, z) && !navBlocked(x, z) && !insideWalls(x, z) && away(POND, { x, z }) > POND.radius + BANK && !waterAt(x, z, BANK);
  const grid = getNavGridOrNull(world);
  if (!grid || getMountedRegion() !== world || !grid.inBounds(x, z) || !grid.isWalkable(x, z)) return false;
  return (visitedValley(world)?.holds(x, z) ?? true) && grid.reachable(playerState.x, playerState.z, x, z);
}

/** whether the ground about a spot is as good as level (no more than `even` metres of a slope): for whatever stands there on more
 *  than two legs */
export function level(world: string | null, { x, z }: Spot, about = 2.5, even = 0.5): boolean {
  const heights = [[0, 0], [about, 0], [-about, 0], [0, about], [0, -about]].map(([a, b]) => onGround(world, { x: x + a, z: z + b }).y);
  return Math.max(...heights) - Math.min(...heights) < even;
}

/** whether the player would not see somebody turn up there: it is behind them, too far off, or something is in the way */
export function unseen(world: string | null, spot: Spot & { lift?: number }): boolean {
  const { x, y, z, yaw } = playerState, dx = spot.x - x, dz = spot.z - z, far = Math.hypot(dx, dz);
  return far > FAR || (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / (far || 1) < 0.25 || !inSight({ x, y, z }, { x: spot.x, y: onGround(world, spot).y + (spot.lift ?? 0), z: spot.z }, world);
}

/** A berth between `min` and `max` metres from the player that nobody sees, in reach and `fit`: on one of the ways of the
 *  world, sooner before the player than behind them, or, where none comes by, in open country. Null: there is none now. */
export function berthNear(world: string | null, [min, max]: readonly [number, number], rnd: () => number = Math.random, fit: (at: Berth) => boolean = () => true): Berth | null {
  const good = (at: Spot) => { const far = away(at); return far >= min && far <= max; };
  const ahead = (at: Spot) => -(at.x - playerState.x) * Math.sin(playerState.yaw) - (at.z - playerState.z) * Math.cos(playerState.yaw);
  const berths: { at: Berth; order: number }[] = [];
  for (const way of waysIn(world)) {
    if (!comesBy(way, max)) continue;
    for (let s = rnd() * STEP, long = lengthOf(way); s < long; s += STEP) {
      const at = alongWay(way, s);
      if (at && good(at)) berths.push({ at: rnd() < 0.5 ? at : reversed(at), order: rnd() + (ahead(at) > 0 ? 0.4 : 0) });
    }
  }
  if (world !== null) {
    for (let i = 0; i < TRIES; i++) {
      const a = rnd() * Math.PI * 2, r = min + rnd() * (max - min), b = rnd() * Math.PI * 2;
      const along = { x: Math.sin(b), z: Math.cos(b) }, at = { x: playerState.x + Math.sin(a) * r, z: playerState.z + Math.cos(a) * r };
      const end = (far: number): Spot => ({ x: at.x + along.x * far, z: at.z + along.z * far });
      berths.push({ at: { ...at, along, onward: [end(60)], back: [end(-60)] }, order: rnd() - 1 });
    }
  }
  berths.sort((a, b) => b.order - a.order);
  return berths.find(({ at }) => standable(world, at) && unseen(world, at) && fit(at))?.at ?? null;
}

/** whether a way has any chance of coming within so many metres of the player: the realm has miles of them */
function comesBy(way: readonly Spot[], far: number): boolean {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, z } of way) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return playerState.x > x0 - far && playerState.x < x1 + far && playerState.z > z0 - far && playerState.z < z1 + far;
}

/** the farthest spot straight on from here, up to `most` metres, that one can walk to */
export function straightOn(world: string | null, from: Spot, along: Spot, most: number): Spot {
  let end = from;
  for (let far = STEP; far <= most; far += STEP) {
    const next = { x: from.x + along.x * far, z: from.z + along.z * far };
    if (!standable(world, next)) break;
    end = next;
  }
  return { x: end.x, z: end.z };
}

const reversed = (at: Berth): Berth => ({ x: at.x, z: at.z, along: { x: -at.along.x, z: -at.along.z }, onward: at.back, back: at.onward });

const offWay = ({ x, z, along }: Berth, ahead: number, right: number): Spot => (
  { x: x + along.x * ahead - along.z * right, z: z + along.z * ahead + along.x * right }
);

/** the spot so far along the way from a berth and so far to the right of it, or the nearest one can stand at */
export function beside(world: string | null, at: Berth, ahead: number, right: number): Spot {
  const spot = offWay(at, ahead, right), near = standable(world, spot) ? spot : getNavGridOrNull(world)?.nearestWalkable(spot.x, spot.z, 5);
  return near && standable(world, near) ? { x: near.x, z: near.z } : { x: at.x, z: at.z };
}

/** what is fenced in at home: the fences are drawn and stop nobody, and so does the brook, so neither is in the walkers' grid */
const FENCED = [...GROUNDS, ...CULTIVATED_PLOTS.filter((plot) => (plot.world ?? null) === null)];

/** whether what reaches `about` metres around a spot at home would stand across a fence or in the brook */
export function acrossAny({ x, z }: Spot, about: number): boolean {
  const dx = BROOK.endX - BROOK.startX, dz = BROOK.endZ - BROOK.startZ;
  const s = Math.min(Math.max(((x - BROOK.startX) * dx + (z - BROOK.startZ) * dz) / (dx * dx + dz * dz), 0), 1);
  return away({ x, z }, { x: BROOK.startX + s * dx, z: BROOK.startZ + s * dz }) < about + BANK
    || FENCED.some((land) => aabbOverlapCenterHalf(land, { x, z, halfX: about, halfZ: about }));
}

/** Room beside the way at a berth for what reaches `about` metres around it, to the right of the way or to its left: level,
 *  clear of trees, walls, fences, water and of every other way, and nobody sees it come there. Null: there is none. */
export function wayside(world: string | null, at: Berth, about: number): Spot | null {
  const right = about + ROAD_HALF_WIDTH + 1;
  return [right, -right].map((far) => offWay(at, 0, far)).find((spot) => (
    unseen(world, spot) && level(world, spot, about) && fromAnyWay(world, spot.x, spot.z) > about + ROAD_HALF_WIDTH
    && standingSolids(world).every((tree) => away(tree, spot) > about + tree.r) && !(world === null && acrossAny(spot, about))
    && [0, 1, 2, 3, 4, 5, 6, 7, 8].every((i) => standable(world, i ? { x: spot.x + about * Math.sin(i * Math.PI / 4), z: spot.z + about * Math.cos(i * Math.PI / 4) } : spot))
  )) ?? null;
}
