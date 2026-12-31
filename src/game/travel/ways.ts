// The whole way by road from wherever the player is in the realm to a place, to one of Richard's challenge grounds, or home. A leaf.
import { SIGNPOST } from '../data/world';
import { TEMPLATE_ARRIVAL_SPAWN } from '../data/worlds';
import { challengeGateOf } from '../realm/challengeGates';
import { HOME_REACH } from '../realm/plan';
import { routeBetween, routeFrom, type Point } from '../realm/routes';
import { trailOf } from '../realm/trails';

/** what one travels to: a place, one of Richard's challenge grounds, or home */
export const HOME = 'home';
export type Goal = string;
/** ...and the one that no road goes to, but a ship, and from where that sails (travel/ferry.ts) */
export const BY_SEA = 'ember-isle', FERRY_FROM = 'lantern-harbor';
/** whether somebody in the open country or at home (`from`: null) is at home */
export const isAtHome = (from: string | null, x: number, z: number): boolean => from === null && Math.max(Math.abs(x), Math.abs(z)) <= HOME_REACH;

/** what is left of a way from where it comes nearest to a spot, or what of it leads there */
function cut(way: readonly Point[], x: number, z: number, part: 'from' | 'to'): Point[] {
  let least = Infinity, i = 1, at: Point = way[0];
  for (let n = 1; n < way.length; n++) {
    const [ax, az] = way[n - 1], [dx, dz] = [way[n][0] - ax, way[n][1] - az], t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const spot: Point = [ax + dx * t, az + dz * t], far = Math.hypot(x - spot[0], z - spot[1]);
    if (far < least) [least, i, at] = [far, n, spot];
  }
  return part === 'from' ? [at, ...way.slice(i)] : [...way.slice(0, i), at];
}

let stray = 0;
/** From where they are on the trail of the place they are in, by the roads, and down the trail of the other to where one arrives; null
 *  where no road goes. */
export function wayTo(goal: Goal, from: string | null, x: number, z: number): Point[] | null {
  const gate = challengeGateOf(goal), to = gate ? 'template-02' : goal === HOME ? null : goal; // (Richard's grounds are along the road to the Tourney Grounds)
  const out = from === null ? [] : [...(trailOf(from) ?? [])].reverse(), isOut = from === null && !isAtHome(from, x, z);
  const whole = isOut ? routeFrom(x, z, to) : routeBetween(from, to), road = whole && gate ? cut(whole, gate.x, gate.z, 'to') : whole;
  if (!road) return null;
  const last: readonly Point[] = gate ? [[gate.x + Math.sin(gate.yaw) * 4, gate.z + Math.cos(gate.yaw) * 4]] : to === null ? [[SIGNPOST.x, SIGNPOST.z + 3]]
    : trailOf(to) ?? [[TEMPLATE_ARRIVAL_SPAWN[to].x, TEMPLATE_ARRIVAL_SPAWN[to].z]];
  const way = [...out, ...road, ...last], left = way.length > 1 ? cut(way, x, z, 'from') : way;
  stray = Math.hypot(left[0][0] - x, left[0][1] - z);
  return ([[x, z], ...left] as Point[]).filter(([px, pz], i, all) => !i || Math.hypot(px - all[i - 1][0], pz - all[i - 1][1]) > 0.5);
}
/** ...and how far off it they are who set out (metres) */
export const farOffTheWay = (...of: Parameters<typeof wayTo>): number => (wayTo(...of) ? stray : Infinity);
