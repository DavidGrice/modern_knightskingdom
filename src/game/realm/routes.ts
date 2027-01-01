// The ways through the realm by road: from the homestead to the gate of any place, and from there to any other. A leaf.
import { GATES, ROADS } from './lines.data';

export type Point = readonly [x: number, z: number];
const keyOf = ([x, z]: Point): string => `${x} ${z}`;
const longOf = (line: readonly Point[]): number => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);

interface Leg { to: string; line: readonly Point[]; long: number }
/** what each fork, gate and end of a road leads to */
const legs = new Map<string, Leg[]>();
const lead = (line: readonly Point[]): void => {
  for (const way of [line, [...line].reverse()]) {
    const from = keyOf(way[0]);
    legs.set(from, [...(legs.get(from) ?? []), { to: keyOf(way[way.length - 1]), line: way, long: longOf(way) }]);
  }
};
ROADS.forEach(lead);
/** The homestead's own roads (data/road.ts) go from its signpost to where these begin: here each of them is a line. */
export const HOME_GATE: Point = [-16, 39];
const AT_HOME = 214;
[...new Map(ROADS.flatMap((line) => [line[0], line[line.length - 1]]).map((end) => [keyOf(end), end])).values()]
  .filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < AT_HOME).forEach((end) => lead([end, HOME_GATE]));

/** where the road to a place ends (null: at home) */
export const gateOf = (place: string | null): Point | undefined => (place === null ? HOME_GATE : GATES[place]);

/** the way over the roads from one of their forks or ends to another, or null where none goes */
function between(start: string, end: string): Point[] | null {
  const far = new Map([[start, 0]]), by = new Map<string, { from: string; line: readonly Point[] }>(), open = new Set([start]);
  while (open.size) {
    const here = [...open].reduce((best, it) => (far.get(it)! < far.get(best)! ? it : best));
    if (here === end) break;
    open.delete(here);
    for (const { to: next, line, long } of legs.get(here) ?? []) {
      const now = far.get(here)! + long;
      if (now >= (far.get(next) ?? Infinity)) continue;
      far.set(next, now);
      by.set(next, { from: here, line });
      open.add(next);
    }
  }
  if (!far.has(end)) return null;
  let route: Point[] = [end.split(' ').map(Number) as unknown as Point];
  for (let at = end; at !== start; at = by.get(at)!.from) route = [...by.get(at)!.line.slice(0, -1), ...route];
  return route;
}

/** The shortest way by road from one place to another, as the points it goes by, or null where no road goes. */
export function routeBetween(from: string | null, to: string | null): Point[] | null {
  const [start, end] = [gateOf(from), gateOf(to)];
  return start && end ? between(keyOf(start), keyOf(end)) : null;
}

/** ...and from any spot of the open country, by the road that is nearest to it */
export function routeFrom(x: number, z: number, to: string | null): Point[] | null {
  const goal = gateOf(to);
  if (!goal) return null;
  let least = Infinity, best: { line: readonly Point[]; i: number; at: Point } | null = null;
  for (const line of ROADS) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [dx, dz] = [line[i][0] - ax, line[i][1] - az], t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const at: Point = [ax + dx * t, az + dz * t], far = Math.hypot(x - at[0], z - at[1]);
    if (far < least) [least, best] = [far, { line, i, at }];
  }
  if (!best) return null;
  // (from there to either of its ends, whichever way is the shorter in all)
  const { line, i, at } = best;
  const ways = [[at, ...line.slice(i)], [at, ...line.slice(0, i).reverse()]].map((begin) => {
    const rest = between(keyOf(begin[begin.length - 1]), keyOf(goal));
    return rest && [...begin, ...rest.slice(1)];
  }).filter((way) => way !== null);
  return ways.sort((a, b) => longOf(a) - longOf(b))[0] ?? null;
}
export const lengthOfRoute = longOf;
