// The trails: from the gate of each of the original's worlds, where the road of the open country ends, over the pass in its mountains and
// down to where whoever travels there arrives, at the beginning of its own road. Nobody has drawn them: each is the easiest way over
// that land, looked for once it is laid.
import { Lines, type Line } from './lines';
import { boxOf, lotOf } from './plan';
import type { Point } from './routes';

/** how far apart the spots are that it goes by (metres), and how steep it may well be (metres up to one along): from there on every bit of
 *  it is a good deal dearer, and nobody gets up what is steeper than TOO_STEEP */
const STEP = 8, EASY = 0.16, TOO_STEEP = 1.6;
const ROUND: readonly (readonly [number, number])[] = [
  [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1],
];

/** The easiest way on foot from one spot of a place's square to another, on the ground that `heightAt` has; null where there is none. */
export function easiest(place: string, from: Point, to: Point, heightAt: (x: number, z: number) => number): Point[] | null {
  const lot = lotOf(place);
  if (!lot) return null;
  const { x0, x1, z0, z1 } = boxOf(lot), cols = Math.floor((x1 - x0) / STEP) + 1, rows = Math.floor((z1 - z0) / STEP) + 1;
  const spot = (n: number): Point => [x0 + (n % cols) * STEP, z0 + Math.floor(n / cols) * STEP];
  const near = ([x, z]: Point): number => Math.max(0, Math.min(rows - 1, Math.round((z - z0) / STEP))) * cols + Math.max(0, Math.min(cols - 1, Math.round((x - x0) / STEP)));
  const heights = new Float32Array(cols * rows).fill(NaN), high = (n: number): number => (Number.isNaN(heights[n]) ? (heights[n] = heightAt(...spot(n))) : heights[n]);
  const far = new Float32Array(cols * rows).fill(Infinity), by = new Int32Array(cols * rows).fill(-1), start = near(from), end = near(to), [ex, ez] = spot(end);
  // (a heap of [how far by there at the least, spot])
  const heap: [number, number][] = [[0, start]];
  const push = (one: [number, number]): void => {
    let i = heap.push(one) - 1;
    for (let up = (i - 1) >> 1; i > 0 && heap[up][0] > heap[i][0]; i = up, up = (i - 1) >> 1) [heap[up], heap[i]] = [heap[i], heap[up]];
  };
  const pop = (): [number, number] => {
    const first = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const [l, r] = [2 * i + 1, 2 * i + 2], least = [i, l, r].reduce((a, b) => (b < heap.length && heap[b][0] < heap[a][0] ? b : a));
        if (least === i) break;
        [heap[i], heap[least]] = [heap[least], heap[i]];
        i = least;
      }
    }
    return first;
  };
  far[start] = 0;
  const done = new Uint8Array(cols * rows);
  while (heap.length) {
    const [, n] = pop();
    if (n === end) break;
    if (done[n]) continue;
    done[n] = 1;
    const col = n % cols, row = (n - col) / cols;
    for (const [dx, dz] of ROUND) {
      if (col + dx < 0 || col + dx >= cols || row + dz < 0 || row + dz >= rows) continue;
      const next = n + dz * cols + dx, long = Math.hypot(dx, dz) * STEP, steep = Math.abs(high(next) - high(n)) / long;
      if (done[next] || steep > TOO_STEEP) continue;
      const now = far[n] + long * (1 + (steep / EASY) ** 2);
      if (now >= far[next]) continue;
      far[next] = now;
      by[next] = n;
      const [x, z] = spot(next);
      push([now + Math.hypot(x - ex, z - ez), next]);
    }
  }
  if (end !== start && by[end] < 0) return null;
  const way: Point[] = [];
  for (let n = by[end]; n >= 0 && n !== start; n = by[n]) way.unshift(spot(n));
  return rounded([from, ...way, to]);
}

/** its corners taken off, twice */
function rounded(line: readonly Point[]): Point[] {
  let on = [...line];
  for (let times = 0; times < 2; times++) {
    on = [on[0], ...on.slice(1).flatMap(([x, z], i): Point[] => { const [a, b] = on[i]; return [[a + (x - a) * 0.25, b + (z - b) * 0.25], [a + (x - a) * 0.75, b + (z - b) * 0.75]]; }), on[on.length - 1]];
  }
  return on;
}

const laid = new Map<string, Line>();
let all = new Lines([], 1);
/** The trail in `place`, or none any more. */
export function layTrail(place: string, line: Line | null): void {
  if (line) laid.set(place, line); else laid.delete(place);
  all = new Lines([...laid.values()], 8);
}
export const trailOf = (place: string): Line | undefined => laid.get(place);
/** how far a spot is from the middle of the nearest of them; Infinity where none is near */
export const trailFar = (x: number, z: number): number => all.far(x, z);
