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

/** The shortest way by road from one place to another, as the points it goes by, or null where no road goes. */
export function routeBetween(from: string | null, to: string | null): Point[] | null {
  const [start, end] = [gateOf(from), gateOf(to)];
  if (!start || !end) return null;
  const far = new Map([[keyOf(start), 0]]), by = new Map<string, { from: string; line: readonly Point[] }>(), open = new Set([keyOf(start)]);
  while (open.size) {
    const here = [...open].reduce((best, it) => (far.get(it)! < far.get(best)! ? it : best));
    if (here === keyOf(end)) break;
    open.delete(here);
    for (const { to: next, line, long } of legs.get(here) ?? []) {
      const now = far.get(here)! + long;
      if (now >= (far.get(next) ?? Infinity)) continue;
      far.set(next, now);
      by.set(next, { from: here, line });
      open.add(next);
    }
  }
  if (!far.has(keyOf(end))) return null;
  let route: Point[] = [end];
  for (let at = keyOf(end); at !== keyOf(start); at = by.get(at)!.from) route = [...by.get(at)!.line.slice(0, -1), ...route];
  return route;
}
export const lengthOfRoute = longOf;
