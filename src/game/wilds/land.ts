// The land of a wild place (types.ts): how high it is at every corner of its ground, what lies on that, and where there is water.
//
// It is the open country, and what the place makes of it. At the edge of its square it is the country and nothing else, so that nobody
// finds a step or a seam there.
import { memoEach } from '@/lib/memo';
import { countryY, PICTURE, soilAt, WATER, type Soil } from '../realm/country';
import { LOTS, type RealmPlace } from '../realm/plan';
import type { Drawn, DrawnGround } from '../realm/mesh';
import { wildPlace } from '.';

/** within so far of the edge it is the country's; and so far from there it is the place's own (metres) */
const EDGE = 4, WITHIN = 22;
const smooth = (t: number): number => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

export interface Lattice {
  /** from its north-west corner, in metres from the middle of the place */
  x0: number;
  z0: number;
  step: number;
  cols: number;
  rows: number;
  heights: Float32Array;
}

/** the heights of the corners of its ground, row by row */
export const latticeOf = memoEach((place: RealmPlace): Lattice => {
  const { x: mx, z: mz, halfX, halfZ } = LOTS[place], { fine: step, shape } = wildPlace(place)!, cols = (2 * halfX) / step + 1, rows = (2 * halfZ) / step + 1;
  const heights = new Float32Array(cols * rows);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
    const x = i * step - halfX, z = j * step - halfZ, y = countryY(mx + x, mz + z), own = smooth((Math.min(halfX - Math.abs(x), halfZ - Math.abs(z)) - EDGE) / (WITHIN - EDGE));
    heights[k] = own > 0 ? y + (shape(x, z, y) - y) * own : y;
  }
  return { x0: -halfX, z0: -halfZ, step, cols, rows, heights };
});

/** How high the ground is at a spot, from the middle of the place: on the triangles that are drawn (as the country's are). */
export function wildY(place: RealmPlace, x: number, z: number): number {
  const { x0, z0, step, cols, rows, heights } = latticeOf(place), u = (x - x0) / step, v = (z - z0) / step;
  const i = Math.max(0, Math.min(cols - 2, Math.floor(u))), j = Math.max(0, Math.min(rows - 2, Math.floor(v))), s = u - i, t = v - j, at = j * cols + i;
  const [nw, ne, sw, se] = [heights[at], heights[at + 1], heights[at + cols], heights[at + cols + 1]];
  return s + t <= 1 ? nw + (ne - nw) * s + (sw - nw) * t : se + (sw - se) * (1 - s) + (ne - se) * (1 - t);
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** what lies on the ground there: the country's, and over it the place's own */
export function wildSoil(place: RealmPlace, x: number, z: number, y: number, soil: Soil): Soil {
  const { x: mx, z: mz, halfX, halfZ } = LOTS[place];
  soilAt(mx + x, mz + z, y, soil);
  const own = smooth((Math.min(halfX - Math.abs(x), halfZ - Math.abs(z)) - EDGE) / (WITHIN - EDGE));
  for (const [[r, g, b], much] of (own > 0 && wildPlace(place)!.soil?.(x, z, y)) || []) {
    const share = Math.min(1, much) * own, all = share + soil.share * (1 - share);
    if (share <= 0) continue;
    const t = share / all;
    [soil.r, soil.g, soil.b, soil.share] = [mix(soil.r, r, t), mix(soil.g, g, t), mix(soil.b, b, t), all];
  }
  return soil;
}

/** its ground, for the graphics card */
export function wildGround(place: RealmPlace): DrawnGround {
  const { x: mx, z: mz } = LOTS[place], { x0, z0, step, cols, rows, heights } = latticeOf(place), soil: Soil = { r: 0, g: 0, b: 0, share: 0 };
  const out: DrawnGround = { position: [], normal: [], uv: [], soil: [], index: [] };
  const high = (i: number, j: number): number => (i < 0 || j < 0 || i >= cols || j >= rows ? countryY(mx + x0 + i * step, mz + z0 + j * step) : heights[j * cols + i]);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
    const x = x0 + i * step, z = z0 + j * step, nx = high(i - 1, j) - high(i + 1, j), nz = high(i, j - 1) - high(i, j + 1), long = Math.hypot(nx, nz, 2 * step);
    out.position.push(x, heights[k], z);
    out.normal.push(nx / long, (2 * step) / long, nz / long);
    out.uv.push((mx + x) / PICTURE, -(mz + z) / PICTURE); // (as the country has it, so that its grass goes on)
    const { r, g, b, share } = wildSoil(place, x, z, heights[k], soil);
    out.soil.push(r, g, b, share);
    if (i && j) out.index.push(k - cols - 1, k - 1, k - cols, k - cols, k - 1, k);
  }
  return out;
}

/** what the picture of the water covers once (metres) */
const RIPPLES = 9;
/** The country's water within its square: level, wherever the ground is lower than that. Null if there is none. */
export function wildWater(place: RealmPlace): Drawn | null {
  const { x0, z0, step, cols, rows, heights } = latticeOf(place), { x: mx, z: mz } = LOTS[place], out: Drawn = { position: [], normal: [], uv: [], index: [] };
  const wet = (i: number, j: number): boolean => Math.min(heights[j * cols + i], heights[j * cols + i + 1], heights[(j + 1) * cols + i], heights[(j + 1) * cols + i + 1]) < WATER;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    if (!wet(i, j)) continue;
    const from = i;
    while (i < cols - 1 && wet(i, j)) i++;
    const at = out.position.length / 3;
    for (const [col, row] of [[from, j], [i, j], [from, j + 1], [i, j + 1]]) {
      const x = x0 + col * step, z = z0 + row * step;
      out.position.push(x, WATER, z);
      out.normal.push(0, 1, 0);
      out.uv.push((mx + x) / RIPPLES, -(mz + z) / RIPPLES);
    }
    out.index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  }
  return out.index.length ? out : null;
}
