// A place as a map has it: what its land is made of and how high it is, its trees and its roads, and what is built there.
// All of it in metres, x growing to the east and z to the south. Where it comes from is src/game/atlas/, and how a style
// draws it src/skins/<style>/map.ts: whoever paints is given a piece of it at a time (`pieceOf`), and asks that.
import { clamp01, ownToWorld } from './math';
import { memoEach, memoFor } from './memo';
import { linesAt, type Field, type Line, type Point } from './outlines';

/** What land can be made of. Where two kinds of ground meet, the one that stands later here is laid over the edge of the other. */
export const LAND_KINDS = [
  'none', 'grass', 'earth', 'sand', 'path', 'floor', 'moss', 'rock', 'ochre', 'snow', 'bank', 'water', 'lava', 'hedge', 'wall',
] as const;
export type LandKind = (typeof LAND_KINDS)[number];
export const kindNumber = (kind: LandKind): number => LAND_KINDS.indexOf(kind);

/** Points `step` metres apart, row by row from north to south, the first of them at (x0, z0). */
export interface Grid {
  readonly x0: number;
  readonly z0: number;
  readonly step: number;
  readonly cols: number;
  readonly rows: number;
}
/** What land is made of at every point, by its number in LAND_KINDS. */
export interface KindGrid extends Grid { readonly kinds: Uint8Array }
/** How high it is there (metres), NaN where that is not known. */
export interface HeightGrid extends Grid { readonly heights: Float32Array }

/** A shape of one kind that lies over all this: its corners in turn, going round as a clock does. */
export interface Patch { readonly kind: LandKind; readonly corners: readonly Point[] }
/** `r`: how far its branches reach */
export interface Tree { readonly x: number; readonly z: number; readonly r: number }
/** a road along `line`, so wide to either side of it */
export interface Way { readonly line: readonly Point[]; readonly half: number }

/** What can stand on a map, in the order it is to be drawn. A `pen` is a piece of land with a fence round it. A `wall` runs along
 *  its longer side, and a `gate` is a way through one. A `brick` is a single one, of a wall that the player lays by hand. And a
 *  `site` is what is still being built, whatever it is to be. */
export const BUILT_KINDS = ['pen', 'field', 'bridge', 'dock', 'site', 'brick', 'fence', 'house', 'tent', 'engine', 'wall', 'gate', 'tower', 'keep'] as const;
export type BuiltKind = (typeof BUILT_KINDS)[number];
/** One thing that is built: its middle, how it is turned there (as three turns it, `ownToWorld`), and how far it reaches from
 *  its middle to either side along its own x and z. */
export interface Built {
  readonly kind: BuiltKind;
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly halfX: number;
  readonly halfZ: number;
}

export interface Land {
  /** what goes on past the edge of the grid as far as anybody looks, or is everywhere if there is none */
  readonly beyond: LandKind;
  readonly grid?: KindGrid;
  /** left out where all of it is level */
  readonly relief?: HeightGrid;
  /** the later over the earlier */
  readonly patches: readonly Patch[];
  readonly trees: readonly Tree[];
  readonly ways: readonly Way[];
  readonly built: readonly Built[];
}

export interface Box { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }

/** What is laid at one time: all of the ground that is of one kind, or patches of one kind that lie over the ground. */
export interface Layer {
  readonly kind: LandKind;
  /** whether these are patches */
  readonly over: boolean;
  /** The outlines of it. A hole in it goes round the other way, so it is to be filled by the `nonzero` rule. They are closed outside
   *  of the box, as far from it as anything is told. */
  readonly areas: Point[][];
  /** Where it ends, or null if that is all along its outlines: patches of one kind may touch or lie over one another, and where one
   *  goes over into the next there is no edge. */
  readonly ends: Line[] | null;
}

/** A piece of a land: what of it is in a box, or reaches into it. */
export interface LandPiece {
  readonly box: Box;
  /** what the land in it is made of, in the order of LAND_KINDS: `none` first if there is a hole in it */
  readonly kinds: readonly LandKind[];
  /** all of that as it is to be laid: first the ground, one kind after the other, and then the patches, the later over the earlier */
  layers(): Layer[];
  /** the shapes that lie over the rest of it, the later over the earlier (`layers` has them as well) */
  readonly patches: readonly Patch[];
  kindAt(x: number, z: number): LandKind;
  /** 0 where nothing is known of it */
  heightAt(x: number, z: number): number;
  /** How much the land rises there for each metre to the east, and to the south: from so far on the one side to as far on the other,
   *  one metre if that is not said. */
  slopeAt(x: number, z: number, far?: number): Point;
  /** whether all of it is as high as the rest */
  readonly level: boolean;
  /** the lines at every height that is a whole number of times `every`, the lowest first */
  heightLines(every: number): (Line & { height: number })[];
  readonly trees: readonly Tree[];
  /** ...and only one of them to every square of `every` metres: enough to draw a wood with, where a tree is as large as the painter
   *  has it. (No square is more than four times as wide as the piece looks round itself.) */
  fewerTrees(every: number): Tree[];
  readonly ways: readonly Way[];
  readonly built: readonly Built[];
}

/** what stands in the next field is drawn as well if it comes this close (metres): shadows, outlines, a hand's unsteadiness */
const NEAR = 3;
/** and one tree may stand for all those in a square this many times as wide */
const WOOD = 4;
/** so far past the edge of a patch one looks whether more of its kind lies there (metres): two that only touch are one */
const BESIDE = 0.05;

const touches = ({ minX, maxX, minZ, maxZ }: Box, x: number, z: number, r: number): boolean => (
  x + r > minX && x - r < maxX && z + r > minZ && z - r < maxZ
);
export const boxOfPoints = (points: readonly Point[]): Box => ({
  minX: Math.min(...points.map(([x]) => x)), maxX: Math.max(...points.map(([x]) => x)),
  minZ: Math.min(...points.map(([, z]) => z)), maxZ: Math.max(...points.map(([, z]) => z)),
});
/** a box with so much more to every side */
export const wider = ({ minX, maxX, minZ, maxZ }: Box, by: number): Box => ({ minX: minX - by, maxX: maxX + by, minZ: minZ - by, maxZ: maxZ + by });
/** the square round a spot that is so far from it to every side */
export const boxRound = (x: number, z: number, half: number): Box => ({ minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half });
/** whether some of one box is in the other, or comes nearer to it than `by` */
export const meet = (a: Box, b: Box, by = 0): boolean => a.minX - by < b.maxX && b.minX - by < a.maxX && a.minZ - by < b.maxZ && b.minZ - by < a.maxZ;

/** whether (x, z) lies within these corners */
export function isWithin(corners: readonly Point[], x: number, z: number): boolean {
  let inside = false;
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
  });
  return inside;
}

/** how far (x, z) is from the line between two points */
export function farFromLine([ax, az]: Point, [bx, bz]: Point, x: number, z: number): number {
  const u = bx - ax, v = bz - az, gone = clamp01(((x - ax) * u + (z - az) * v) / (u * u + v * v || 1));
  return Math.hypot(x - ax - u * gone, z - az - v * gone);
}

/** where the way from one point to another crosses a closed line, by how much of the way has been gone there (0 to 1) */
const crossings = ([ax, az]: Point, [bx, bz]: Point, outline: readonly Point[]): number[] => outline.flatMap(([cx, cz], i) => {
  const [dx, dz] = outline[(i + 1) % outline.length], [u, v, p, q] = [bx - ax, bz - az, dx - cx, dz - cz], turned = u * q - v * p;
  const gone = ((cx - ax) * q - (cz - az) * p) / turned, there = ((cx - ax) * v - (cz - az) * u) / turned;
  return gone > 0 && gone < 1 && there >= 0 && there <= 1 ? [gone] : []; // (neither is a number where the two run side by side)
});

/** What is left of a closed line that goes round as a clock does without the stretches past which one of `others` lies. */
function withoutSeams(outline: readonly Point[], others: readonly (readonly Point[])[]): Line[] {
  const lines: Point[][] = [];
  /** `on`: whether the last of the lines goes on */
  let on = false, whole = true;
  for (const [i, [ax, az]] of outline.entries()) {
    const [bx, bz] = outline[(i + 1) % outline.length], long = Math.hypot(bx - ax, bz - az);
    if (!long) continue;
    const [outX, outZ] = [((bz - az) / long) * BESIDE, ((ax - bx) / long) * BESIDE];
    const at = (gone: number): Point => [ax + (bx - ax) * gone, az + (bz - az) * gone];
    const cuts = others.flatMap((other) => crossings([ax + outX, az + outZ], [bx + outX, bz + outZ], other)).sort((a, b) => a - b);
    let from = 0;
    for (const to of [...cuts, 1]) {
      const [x, z] = at((from + to) / 2), seam = others.some((other) => isWithin(other, x + outX, z + outZ));
      if (!seam && !on) lines.push([at(from)]);
      if (!seam) lines[lines.length - 1].push(at(to));
      else whole = false;
      on = !seam;
      from = to;
    }
  }
  if (whole) return [{ points: [...outline], closed: true }];
  // (the last of them goes on into the first, unless the outline begins where one of them does)
  const [[x, z]] = outline, [first] = lines;
  if (on && lines.length > 1 && first[0][0] === x && first[0][1] === z) first.unshift(...lines.pop()!.slice(0, -1));
  return lines.map((points) => ({ points, closed: false }));
}
/** a patch, and the box that it takes up */
interface Spread extends Patch { readonly reach: Box }
/** Where some patches end if `all` of their kind are taken together, or null if none of them comes near another. */
function endsOf(some: readonly Spread[], all: readonly Spread[]): Line[] | null {
  const beside = some.map((one) => all.filter((other) => other !== one && meet(one.reach, other.reach, BESIDE)).map(({ corners }) => corners));
  return beside.some((others) => others.length) ? some.flatMap(({ corners }, i) => withoutSeams(corners, beside[i])) : null;
}

/** where a point of a grid is in its lists, or -1 for one that it does not have */
const numberIn = ({ cols, rows }: Grid, col: number, row: number): number => (col >= 0 && row >= 0 && col < cols && row < rows ? row * cols + col : -1);
/** the points of a grid in the box and as near to it as this, and round those one more to every side, where outlines are closed: as a
 *  grid of their own */
function around(grid: Grid, box: Box, near: number): Grid & { col0: number; row0: number } {
  const { x0, z0, step } = grid, margin = Math.ceil(near / step) + 1, col0 = Math.floor((box.minX - x0) / step) - margin, row0 = Math.floor((box.minZ - z0) / step) - margin;
  return {
    col0, row0, x0: x0 + col0 * step, z0: z0 + row0 * step, step,
    cols: Math.ceil((box.maxX - x0) / step) + margin + 1 - col0, rows: Math.ceil((box.maxZ - z0) / step) + margin + 1 - row0,
  };
}
/** ...with what the lists of the whole grid have for each of them, or `past` where that has ended */
function copyTo<T extends Uint8Array | Float32Array>(to: T, grid: Grid, { col0, row0, cols, rows }: ReturnType<typeof around>, from: T, past: number): T {
  for (let row = 0, n = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++, n++) {
      const at = numberIn(grid, col0 + col, row0 + row);
      to[n] = at < 0 ? past : from[at];
    }
  }
  return to;
}

/** the first and the last of the columns and of the rows of a grid in which there is some of a kind: no last one if there is none */
interface Room { west: number; east: number; north: number; south: number }
/** ...for every kind, by its number */
function roomsOf({ cols, rows }: Grid, kinds: Uint8Array): Room[] {
  const rooms = LAND_KINDS.map((): Room => ({ west: cols, east: -1, north: rows, south: -1 }));
  for (let row = 0, n = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++, n++) {
      const room = rooms[kinds[n]];
      if (col < room.west) room.west = col;
      if (col > room.east) room.east = col;
      if (row < room.north) room.north = row;
      room.south = row;
    }
  }
  return rooms;
}
const fieldOf = ({ x0, z0, step, cols, rows }: Grid, at: Float32Array): Field => ({ x0, y0: z0, step, cols, rows, at });
/** How much of what is round each point is of this kind, 0 to 1, but nothing along the edge of the grid: that closes every outline.
 *  (Without it an edge would be a flight of steps.) Only for the part of the grid that has some of it. */
function shareOf(kind: number, { x0, z0, step, cols, rows }: Grid, all: Uint8Array, { west, east, north, south }: Room): Field {
  const left = Math.max(0, west - 2), top = Math.max(0, north - 2), wide = Math.min(cols, east + 3) - left, high = Math.min(rows, south + 3) - top;
  const at = new Float32Array(wide * high);
  for (let row = Math.max(1, top); row < Math.min(rows - 1, top + high); row++) {
    for (let col = Math.max(1, left), n = row * cols + col; col < Math.min(cols - 1, left + wide); col++, n++) {
      let sum = all[n] === kind ? 4 : 0;
      if (all[n - 1] === kind) sum += 2;
      if (all[n + 1] === kind) sum += 2;
      if (all[n - cols] === kind) sum += 2;
      if (all[n + cols] === kind) sum += 2;
      if (all[n - cols - 1] === kind) sum++;
      if (all[n - cols + 1] === kind) sum++;
      if (all[n + cols - 1] === kind) sum++;
      if (all[n + cols + 1] === kind) sum++;
      at[(row - top) * wide + col - left] = sum / 16;
    }
  }
  return fieldOf({ x0: x0 + left * step, z0: z0 + top * step, step, cols: wide, rows: high }, at);
}

/** Of the trees in a list only the first to every square of so many metres: always the same ones, whichever piece they are seen on. */
const thinned = memoFor((trees: readonly Tree[]) => memoEach((every: number): Tree[] => {
  const taken = new Set<string>();
  return trees.filter(({ x, z }) => {
    const square = `${Math.floor(x / every)},${Math.floor(z / every)}`;
    return !taken.has(square) && !!taken.add(square);
  });
}));

/** What of `land` is in `box`, or as near to it as `near` metres: as far as what stands in the next field is seen in this one, by its
 *  shadow, a broad line or an unsteady hand. */
export function pieceOf(land: Land, box: Box, near = NEAR): LandPiece {
  const { beyond, grid, relief } = land;
  const patches = land.patches.map((patch): Spread => ({ ...patch, reach: boxOfPoints(patch.corners) })).filter(({ reach }) => meet(box, reach, near));
  const found = new Set(patches.map(({ kind }) => kind)), { minX, maxX, minZ, maxZ } = wider(box, near);
  /** the outlines of the ground of a kind */
  let ground = (kind: LandKind): Point[][] => (kind === beyond ? [[[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]]] : []);
  if (grid) {
    const part = around(grid, box, near), kinds = copyTo(new Uint8Array(part.cols * part.rows), grid, part, grid.kinds, kindNumber(beyond)), rooms = roomsOf(part, kinds);
    rooms.forEach(({ east }, kind) => { if (east >= 0) found.add(LAND_KINDS[kind]); });
    ground = (kind) => {
      const n = kindNumber(kind);
      return rooms[n].east < 0 ? [] : linesAt(shareOf(n, part, kinds, rooms[n]), 0.5).map(({ points }) => points);
    };
  } else found.add(beyond);

  /** NaN where nothing is known */
  const heightOver = (x: number, z: number): number => {
    if (!relief) return 0;
    const across = (x - relief.x0) / relief.step, down = (z - relief.z0) / relief.step, col = Math.floor(across), row = Math.floor(down);
    const at = (dx: number, dz: number): number => { const n = numberIn(relief, col + dx, row + dz); return n < 0 ? NaN : relief.heights[n]; };
    const u = across - col, v = down - row;
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  };
  const isNear = ({ x, z, r }: Tree): boolean => touches(box, x, z, r + near);

  return {
    box,
    kinds: LAND_KINDS.filter((kind) => found.has(kind)),
    patches,
    layers() {
      const layers = LAND_KINDS.map((kind): Layer => ({ kind, over: false, areas: ground(kind), ends: null })).filter(({ areas }) => areas.length);
      patches.forEach(({ kind }, first) => {
        if (patches[first - 1]?.kind === kind) return;
        const next = patches.findIndex((patch, i) => i > first && patch.kind !== kind), some = patches.slice(first, next < 0 ? undefined : next);
        layers.push({ kind, over: true, areas: some.map(({ corners }) => [...corners]), ends: endsOf(some, patches.filter((patch) => patch.kind === kind)) });
      });
      return layers;
    },
    kindAt(x, z) {
      const patch = patches.findLast(({ corners, reach }) => touches(reach, x, z, 0) && isWithin(corners, x, z));
      if (patch || !grid) return patch?.kind ?? beyond;
      const at = numberIn(grid, Math.round((x - grid.x0) / grid.step), Math.round((z - grid.z0) / grid.step));
      return at < 0 ? beyond : LAND_KINDS[grid.kinds[at]];
    },
    heightAt: (x, z) => heightOver(x, z) || 0,
    level: !relief,
    slopeAt(x, z, far = 1) { // (level along the edge of what is known)
      const slope = (before: number, past: number): number => (past - before) / (2 * far) || 0;
      return [slope(heightOver(x - far, z), heightOver(x + far, z)), slope(heightOver(x, z - far), heightOver(x, z + far))];
    },
    heightLines(every) {
      if (!relief) return [];
      const part = around(relief, box, near), all = copyTo(new Float32Array(part.cols * part.rows), relief, part, relief.heights, NaN);
      let lowest = Infinity, highest = -Infinity;
      for (const y of all) { if (y < lowest) lowest = y; if (y > highest) highest = y; }
      const lines: (Line & { height: number })[] = [];
      for (let height = Math.floor(lowest / every + 1) * every; height < highest; height += every) {
        for (const line of linesAt(fieldOf(part, all), height)) lines.push({ ...line, height });
      }
      return lines;
    },
    trees: land.trees.filter(isNear),
    fewerTrees: (every) => thinned(land.trees)(Math.min(every, WOOD * near)).filter(isNear),
    ways: land.ways.filter(({ line, half }) => meet(box, boxOfPoints(line), half + near)),
    built: land.built.filter(({ x, z, halfX, halfZ }) => touches(box, x, z, Math.hypot(halfX, halfZ) + near)),
  };
}

/** whether the ground itself is the very same one, whatever stands on it or is laid over it */
export const isSameGround = (a: Land, b: Land): boolean => a.beyond === b.beyond && a.grid === b.grid && a.relief === b.relief;

/** Where a map of `before` is no map of `after`: a box round everything that has come, gone or changed there, as far as a piece that
 *  looks so far round itself (`pieceOf`) is another by it. All of it is another if the ground is: ask that first. (What is the same
 *  object in both is not looked at.) */
export function changedIn(before: Land, after: Land, near = NEAR): Box[] {
  const boxes: Box[] = [];
  const compare = <T>(was: readonly T[], is: readonly T[], boxOf: (one: T) => Box): void => {
    if (was === is) return;
    const [old, now] = [new Set(was), new Set(is)], gone = was.filter((one) => !now.has(one)), come = is.filter((one) => !old.has(one));
    const still = new Set(gone.map((one) => JSON.stringify(one))), again = new Set(come.map((one) => JSON.stringify(one)));
    for (const one of come) if (!still.has(JSON.stringify(one))) boxes.push(wider(boxOf(one), near));
    for (const one of gone) if (!again.has(JSON.stringify(one))) boxes.push(wider(boxOf(one), near));
  };
  compare(before.patches, after.patches, ({ corners }) => boxOfPoints(corners));
  compare(before.trees, after.trees, ({ x, z, r }) => roomRound(x, z, r + WOOD * near)); // (another may stand for its square now)
  compare(before.ways, after.ways, ({ line, half }) => wider(boxOfPoints(line), half));
  compare(before.built, after.built, ({ x, z, halfX, halfZ }) => roomRound(x, z, Math.hypot(halfX, halfZ)));
  return boxes;
}
const roomRound = (x: number, z: number, r: number): Box => ({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });

/* ---------- shapes to lay over a land ---------- */

/** a round one */
export const roundPatch = (kind: LandKind, x: number, z: number, r: number, sides = 40): Patch => ({
  kind, corners: Array.from({ length: sides }, (_, i) => [x + Math.cos((i * Math.PI * 2) / sides) * r, z + Math.sin((i * Math.PI * 2) / sides) * r] as const),
});
/** one with four corners, so far from its middle to either side */
export const oblongPatch = (kind: LandKind, x: number, z: number, halfX: number, halfZ: number, turn = 0): Patch => ({
  kind, corners: cornersOf({ x, z, turn, halfX, halfZ }),
});
/** the four corners of something that is built, from its upper left if it is not turned, as a clock goes */
export function cornersOf({ x, z, turn, halfX, halfZ }: Omit<Built, 'kind'>): Point[] {
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const corner = ownToWorld({ x, z, turn }, u * halfX, v * halfZ);
    return [corner.x, corner.z];
  });
}
/** a strip along a line, so wide to either side of it */
export function stripPatch(kind: LandKind, line: readonly Point[], half: number): Patch {
  const aside = line.map(([x, z], i): Point => {
    const [ax, az] = line[i - 1] ?? [x, z], [bx, bz] = line[i + 1] ?? [x, z], long = Math.hypot(bx - ax, bz - az) || 1;
    return [(-(bz - az) / long) * half, ((bx - ax) / long) * half]; // (to the right of whoever goes along it)
  });
  const left = line.map(([x, z], i): Point => [x - aside[i][0], z - aside[i][1]]), right = line.map(([x, z], i): Point => [x + aside[i][0], z + aside[i][1]]);
  return { kind, corners: [...left, ...right.reverse()] };
}
