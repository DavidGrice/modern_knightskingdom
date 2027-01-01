// The open country: the ground between the places of the realm, with its river, its roads and its shores, and the sea round it all.
//
// It is worked out, not drawn, and from a lattice of squares (CELL): how high each of its corners lies says heightOf, and between
// the corners the ground is as flat as the two triangles there that are drawn of it (components/realm/Country.tsx). So whoever
// stands on it stands on what one sees.
//
// It is level, at height 0, where it meets the homestead and the edge of any place's square (plan.ts), and rolls in low hills
// between. Water lies wherever the ground is lower than WATER: in the river's bed, and past the shore.
//
// In metres. A leaf: it knows nothing but the plan.
import { hash2 } from './noise';
import { ISLE, RIVER, ROADS, SHORE } from './lines.data';
import { closed, Lines, within } from './lines';
import { boxOf, depthIn, HOME_REACH, isWild, LOTS, type Box } from './plan';

/** the ground that the picture of grass covers once (metres) */
export const PICTURE = 70;
/** a side of a square of the lattice */
export const CELL = 4;
/** how high the water lies, everywhere */
export const WATER = -0.55;
/** nobody wades into water deeper than this, on foot or in the saddle */
export const WADE = 1;
/** how low the bed of the sea lies where it is no concern of anybody's any more */
const BED = -6;

/** how far each way the lattice goes: some way out to sea on every side */
export const REACH: Box = { x0: -2560, x1: 2560, z0: -2560, z1: 2560 };

/** what the country leaves to others: the homestead, and the square of each place that has a land of its own */
const TAKEN: readonly Box[] = [{ x0: -HOME_REACH, x1: HOME_REACH, z0: -HOME_REACH, z1: HOME_REACH }, ...Object.entries(LOTS).filter(([place]) => !isWild(place)).map(([, it]) => boxOf(it))];
/** how far a spot is from the nearest of those; 0 within one */
export function fromTaken(x: number, z: number): number {
  let least = Infinity;
  for (const box of TAKEN) least = Math.min(least, -depthIn(box, x, z));
  return Math.max(0, least);
}

const smooth = (t: number): number => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** hills so many metres apart: 0 to 1, and as good as never the same twice */
export function rolling(x: number, z: number, apart: number, seed: number): number {
  const u = x / apart, v = z / apart, i = Math.floor(u), j = Math.floor(v), s = smooth(u - i), t = smooth(v - j);
  return mix(mix(hash2(i, j, seed), hash2(i + 1, j, seed), s), mix(hash2(i, j + 1, seed), hash2(i + 1, j + 1, seed), s), t);
}

// ---- shores, river, roads ----

/** as far to either side of a shore as it says anything of what lies there */
const COAST = 120;
const shores = [SHORE, ISLE].map(closed);
const shore = new Lines(shores, COAST);
const onLand = (x: number, z: number): boolean => within(SHORE, x, z) || within(ISLE, x, z);
/** (whether a whole square of the map is on land that no shore comes near is worked out once) */
const inland = new Map<number, boolean>();
/** how far inland a spot lies, or, below 0, out at sea: no more than COAST either way */
export function shoreAt(x: number, z: number): number {
  const far = shore.far(x, z);
  if (far !== Infinity) return onLand(x, z) ? far : -far;
  const key = (Math.floor(x / 64) + 4096) * 8192 + Math.floor(z / 64) + 4096;
  let land = inland.get(key);
  if (land === undefined) inland.set(key, land = onLand(x, z));
  return land ? COAST : -COAST;
}

/** half as wide as the river's bed is, from bank to bank */
const BED_HALF = 8;
/** how far from its middle the land comes down to it */
const DALE = 80;
const river = new Lines([RIVER], DALE);
export const riverFar = (x: number, z: number): number => river.far(x, z);
/** Where one can wade through it: shallows, some way off its one bridge, so that nobody has to go all the way round. */
export const FORDS = [{ x: 380, z: -470 }, { x: 321, z: 100 }, { x: 484, z: 476 }] as const;
const FORD = 16;

/** Its one bridge, where a road goes over it: its middle, and which way whoever comes from home looks on it. The banks stand so much
 *  closer together there (metres), as far round it as that, for the bridge is no longer (scenery.ts). */
export const BRIDGE = { x: 327.7, z: -57.8, yaw: -0.961 } as const;
const CLOSER = 3, BANKS = 9;

/** half as wide as a road is */
export const ROAD_HALF = 3;
/** how far from its middle the ground is levelled for it, and how far from there it has come up to what it was */
const LEVELLED = 6, VERGE = 30;
const roads = new Lines(ROADS, VERGE);
/** how far a spot is from the middle of the nearest road of the open country; Infinity where none is near */
export const roadFar = (x: number, z: number): number => roads.far(x, z);

// ---- how high it is ----

/** as near the edge of what is not its own it is level, and so far from there its hills are as high as they get */
const LEVEL = 14, HILLS = 130;

function heightOf(x: number, z: number): number {
  const off = fromTaken(x, z);
  const inShore = shoreAt(x, z);
  if (inShore <= -COAST) return BED;
  // the hills, long ones with smaller ones on them; a road goes over the long ones alone
  const calm = smooth((off - LEVEL) / (HILLS - LEVEL));
  const long = 11 * Math.max(0, rolling(x, z, 170, 1) * 0.72 + rolling(x, z, 83, 2) * 0.28 - 0.2);
  const all = long + 1.6 * rolling(x, z, 34, 3), road = roads.far(x, z);
  let y = calm * mix(long * 0.8, all, smooth((road - LEVELLED) / (VERGE - LEVELLED)));
  // the river, in a dale of its own
  let stream = river.far(x, z);
  if (stream < DALE) {
    stream += CLOSER * (1 - smooth((Math.hypot(x - BRIDGE.x, z - BRIDGE.z) - BANKS) / 14));
    y *= smooth((stream - BED_HALF - 2) / (DALE - BED_HALF - 2));
    if (stream < BED_HALF + 2) {
      let deep = -2.3;
      for (const ford of FORDS) deep = mix(-1.05, deep, smooth((Math.hypot(x - ford.x, z - ford.z) - FORD / 2) / FORD));
      y = Math.min(y, mix(deep, 0, smooth((stream - 2) / BED_HALF)));
    }
  }
  // the beach, and the bed of the sea
  if (inShore < 60) {
    const beach = inShore > 0 ? WATER + inShore * 0.05 : Math.max(BED, WATER + inShore * 0.07);
    y = Math.min(y, mix(beach, Math.max(y, beach), smooth((inShore - 8) / 50)));
  }
  // (and where it borders on what is not its own there is no step, river or not)
  return y * smooth(off / 6);
}

// ---- the lattice ----

/** so many squares to a side of a piece of it, which is worked out as one when any of it is first asked about */
export const PIECE = 64;
const COLUMNS = (REACH.x1 - REACH.x0) / CELL / PIECE;
/** how many pieces there are to the east and to the south */
export const PIECES = { x: COLUMNS, z: (REACH.z1 - REACH.z0) / CELL / PIECE } as const;
const pieces: (Float32Array | undefined)[] = [];
const ROW = PIECE + 1;

/** the heights of the corners of a piece, row by row from its north-west one */
export function pieceOf(px: number, pz: number): Float32Array {
  const at = pz * COLUMNS + px, there = pieces[at];
  if (there) return there;
  const heights = new Float32Array(ROW * ROW);
  for (let j = 0, k = 0; j < ROW; j++) for (let i = 0; i < ROW; i++) heights[k++] = heightOf(REACH.x0 + (px * PIECE + i) * CELL, REACH.z0 + (pz * PIECE + j) * CELL);
  return pieces[at] = heights;
}
/** whether that has been done for a piece already */
export const isReady = (px: number, pz: number): boolean => !!pieces[pz * COLUMNS + px];

const WIDE = COLUMNS * PIECE, DEEP = PIECES.z * PIECE;
/** the height of a corner of the lattice, counted from its north-west one */
function cornerY(i: number, j: number): number {
  if (i < 0 || j < 0 || i > WIDE || j > DEEP) return BED;
  const px = Math.min(COLUMNS - 1, Math.floor(i / PIECE)), pz = Math.min(PIECES.z - 1, Math.floor(j / PIECE));
  return pieceOf(px, pz)[(j - pz * PIECE) * ROW + i - px * PIECE];
}

/** How high the country lies at (x, z). (Each square is two triangles that meet along the way from its north-east corner to its
 *  south-west one.) */
export function countryY(x: number, z: number): number {
  const u = (x - REACH.x0) / CELL, v = (z - REACH.z0) / CELL, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
  const ne = cornerY(i + 1, j), sw = cornerY(i, j + 1);
  if (s + t <= 1) {
    const nw = cornerY(i, j);
    return nw + (ne - nw) * s + (sw - nw) * t;
  }
  const se = cornerY(i + 1, j + 1);
  return se + (sw - se) * (1 - s) + (ne - se) * (1 - t);
}

/** whether water lies there, and is too deep to wade into */
export const isTooDeep = (x: number, z: number): boolean => countryY(x, z) < WATER - WADE;

/** How far along the straight way from a to b, 0 to 1, it first comes to the ground of the country, or Infinity. It is looked at
 *  square by square: no ridge is too narrow for it. */
export function countryMeets(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  // where the way goes over a line of the lattice, or over the middle of a square: between two of those it is over one triangle
  const over = (t: number): number => ay + dy * t - countryY(ax + dx * t, az + dz * t);
  let was = 0, above = over(0);
  if (above <= 0) return 0;
  const [u, v, du, dv] = [(ax - REACH.x0) / CELL, (az - REACH.z0) / CELL, dx / CELL, dz / CELL];
  const lines = [[u, du], [v, dv], [u + v, du + dv]].map(([at, by_]) => (
    { step: by_ ? 1 / Math.abs(by_) : Infinity, next: by_ ? ((by_ > 0 ? Math.floor(at) + 1 - at : at - Math.ceil(at) + 1) / Math.abs(by_)) : Infinity }));
  for (;;) {
    const first = lines[0].next <= lines[1].next ? (lines[0].next <= lines[2].next ? lines[0] : lines[2]) : lines[1].next <= lines[2].next ? lines[1] : lines[2];
    const t = Math.min(1, first.next), now = over(t);
    if (now <= 0) return was + (t - was) * (above / (above - now));
    if (t >= 1) return Infinity;
    [was, above] = [t, now];
    first.next += first.step;
  }
}

/** whether a spot belongs to the open country (under a wild place as well), and not to the homestead or the square of any other */
export const isOpen = (x: number, z: number): boolean => fromTaken(x, z) > 0;

// ---- what it is of ----

/** what grows or lies on the ground at a spot, over the grass: a colour, and how much of it (0 to 1) */
export interface Soil { r: number; g: number; b: number; share: number }
const SAND = [0.79, 0.68, 0.43], MUD = [0.36, 0.3, 0.2], ASH = [0.09, 0.075, 0.08], PEAT = [0.17, 0.2, 0.12], STRAW = [0.42, 0.42, 0.13], MOSS = [0.1, 0.25, 0.08];

/** (written into `soil`, which is handed back: every corner of the ground asks) */
export function soilAt(x: number, z: number, y: number, soil: Soil): Soil {
  soil.r = soil.g = soil.b = soil.share = 0;
  const lay = ([r, g, b]: readonly number[], share: number): void => {
    if (share <= 0) return;
    const all = share + soil.share * (1 - share), t = share / all;
    soil.r = mix(soil.r, r, t); soil.g = mix(soil.g, g, t); soil.b = mix(soil.b, b, t); soil.share = all;
  };
  if (!isOpen(x, z)) return soil;
  // broad patches, drier and wetter than the rest: the picture of the grass is the same every 70 m
  const near = smooth(fromTaken(x, z) / 60), dry = rolling(x, z, 118, 5) + rolling(x, z, 41, 6) * 0.4;
  lay(STRAW, near * 0.4 * smooth((dry - 0.78) / 0.35));
  lay(MOSS, near * 0.45 * smooth((0.58 - dry) / 0.35));
  lay(PEAT, 0.75 * smooth(1.25 - Math.hypot(x + 1776, z - 832) / 330));
  const inShore = shoreAt(x, z), isle = Math.hypot(x - 1656, z + 1976) < 320;
  if (isle) lay(ASH, 1);
  else if (inShore < 40) lay(SAND, smooth((34 - inShore) / 16));
  if (river.far(x, z) < BED_HALF + 5) lay(MUD, smooth((0.25 - y) / 0.6));
  return soil;
}
