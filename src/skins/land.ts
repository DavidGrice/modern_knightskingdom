// What the painters of maps have in common (skin.ts, `MapStyle`). The pen draws in metres, x to the east and z to the south, where
// things are in the world; a line is so many times as wide as the finest one that is still seen well (`thin`).
//
// A map is painted in squares, each by itself, and they lie side by side: whatever is there by chance has to come from the place it
// is at (`strewn`), or it would end at the edge of a square.
import { boxOfPoints, BUILT_KINDS, cornersOf, farFromLine, isWithin, type Box, type Built, type BuiltKind, type LandKind, type LandPiece } from '@/lib/land';
import { worldToOwn } from '@/lib/math';
import type { Line, Point } from '@/lib/outlines';
import { chance, TURN } from './paint';
import type { MapScale, Stand } from './skin';

type Pen = CanvasRenderingContext2D;
type Fill = string | CanvasGradient | CanvasPattern;

/* ---------- what the land is made of ---------- */

/** Lines as one shape, the closed ones to be filled by the `nonzero` rule. Their corners are rounded off, but no farther along a side
 *  than `soft`: the edge of a wood becomes one line that way, and a wall keeps its corners. */
export function shapeOf(lines: readonly Line[], soft: number): Path2D {
  const shape = new Path2D();
  for (const { points, closed } of lines) {
    points.forEach(([x, z], i) => {
      const go = i ? 'lineTo' : 'moveTo', from = points[i - 1] ?? (closed && points[points.length - 1]), to = points[i + 1] ?? (closed && points[0]);
      if (!from || !to) { shape[go](x, z); return; } // (where an open one begins and ends)
      const before = Math.min(0.5, soft / (Math.hypot(x - from[0], z - from[1]) || 1)), after = Math.min(0.5, soft / (Math.hypot(to[0] - x, to[1] - z) || 1));
      shape[go](x + (from[0] - x) * before, z + (from[1] - z) * before);
      shape.quadraticCurveTo(x, z, x + (to[0] - x) * after, z + (to[1] - z) * after);
    });
    if (closed) shape.closePath();
  }
  return shape;
}

/** What a piece of land is made of, one layer after the other: the ground, each kind of it over the edge of those before, and then the
 *  patches that lie over it. A line round one goes along its `edge`: that has none where two patches of one kind go over into each
 *  other, as a room does into the passage that leads out of it. (Such an edge has ends: they want a round cap.) */
export function* laid(piece: LandPiece, { thin }: MapScale): Generator<[kind: LandKind, shape: Path2D, edge: Path2D, over: boolean]> {
  for (const { kind, areas, ends, over } of piece.layers()) {
    const shape = shapeOf(areas.map((points) => ({ points, closed: true })), 1.5 * thin);
    yield [kind, shape, ends ? shapeOf(ends, 1.5 * thin) : shape, over];
  }
}

/** all of a piece in one colour, a little past its edge */
export function flood(g: Pen, { minX, minZ, maxX, maxZ }: Box, colour: Fill): void {
  g.fillStyle = colour;
  g.fillRect(minX - 1, minZ - 1, maxX - minX + 2, maxZ - minZ + 2);
}
/** a shape in one colour, and so much past its edge: two that only touch would let through what is under them */
export function filled(g: Pen, shape: Path2D, colour: Fill, past = 0): void {
  g.fillStyle = colour;
  g.fill(shape);
  if (past) edged(g, shape, colour, 2 * past);
}
export function edged(g: Pen, shape: Path2D, colour: Fill, wide: number): void {
  g.strokeStyle = colour;
  g.lineWidth = wide;
  g.stroke(shape);
}
/** a broken line along it: `line` metres of that, and `gap` metres of nothing, which the round ends of a pen would close */
export function dashed(g: Pen, shape: Path2D, colour: Fill, wide: number, line: number, gap: number): void {
  const { lineCap } = g;
  g.lineCap = 'butt';
  g.setLineDash([line, gap]);
  edged(g, shape, colour, wide);
  g.setLineDash([]);
  g.lineCap = lineCap;
}
/** `draw`, and nothing of it past the edge of a shape */
export function within(g: Pen, shape: Path2D, draw: () => void): void {
  g.save();
  g.clip(shape);
  draw();
  g.restore();
}

/* ---------- what is there by chance ---------- */

/** `each` for places strewn over a box and as far as `past` round it, one to every square of `every` metres, and always the same
 *  ones. `n` is a number of its own that a place throws its dice with (`chance`). */
export function strewn({ minX, maxX, minZ, maxZ }: Box, every: number, past: number, each: (x: number, z: number, n: number) => void): void {
  for (let row = Math.floor((minZ - past) / every); row * every < maxZ + past; row++) {
    for (let col = Math.floor((minX - past) / every); col * every < maxX + past; col++) {
      const n = col * 31.17 + row * 57.43;
      each((col + chance(n)) * every, (row + chance(n + 0.37)) * every, n);
    }
  }
}

/** a round spot with an unsteady edge */
export function blot(g: Pen, x: number, z: number, r: number, n: number, rough = 0.25): void {
  const at = (i: number): Point => { const a = (i * TURN) / 9, far = r * (1 + (chance(n + (i % 9) * 0.61) - 0.5) * 2 * rough); return [x + Math.cos(a) * far, z + Math.sin(a) * far]; };
  g.beginPath();
  for (let i = 0; i <= 9; i++) {
    const [ax, az] = at(i), [bx, bz] = at(i + 1);
    if (i) g.quadraticCurveTo(ax, az, (ax + bx) / 2, (az + bz) / 2);
    else g.moveTo((ax + bx) / 2, (az + bz) / 2);
  }
  g.closePath();
}

/** Lines over all of a box and a little past it, `every` metres apart, and always the same ones: from west to east, or turned by so
 *  much as a clock turns. They begin at a multiple of `again`, for a line that is broken in steps of that. */
export function hatched(g: Pen, { minX, maxX, minZ, maxZ }: Box, every: number, angle = 0, again = every): void {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)], corners = [[minX - 1, minZ - 1], [maxX + 1, minZ - 1], [maxX + 1, maxZ + 1], [minX - 1, maxZ + 1]];
  const along = corners.map(([x, z]) => x * cos + z * sin), across = corners.map(([x, z]) => z * cos - x * sin);
  const from = Math.floor(Math.min(...along) / again) * again, to = Math.max(...along);
  g.beginPath();
  for (let n = Math.floor(Math.min(...across) / every) * every; n <= Math.max(...across); n += every) {
    g.moveTo(from * cos - n * sin, from * sin + n * cos);
    g.lineTo(to * cos - n * sin, to * sin + n * cos);
  }
}

/* ---------- how high it is ---------- */

/** Colour laid over all of a piece, asked for at points `every` metres apart, and running softly from one to the next: red, green
 *  and blue up to 255, and how much of it, 0 to 1. */
export function veil(g: Pen, { minX, maxX, minZ, maxZ }: Box, every: number, of: (x: number, z: number) => readonly [number, number, number, number]): void {
  const col0 = Math.floor(minX / every) - 1, row0 = Math.floor(minZ / every) - 1, cols = Math.ceil(maxX / every) + 2 - col0, rows = Math.ceil(maxZ / every) + 2 - row0;
  const sheet = document.createElement('canvas');
  sheet.width = cols;
  sheet.height = rows;
  const pen = sheet.getContext('2d')!, picture = pen.createImageData(cols, rows);
  for (let row = 0, at = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++, at += 4) {
      const [red, green, blue, much] = of((col0 + col) * every, (row0 + row) * every);
      picture.data[at] = red;
      picture.data[at + 1] = green;
      picture.data[at + 2] = blue;
      picture.data[at + 3] = much * 255;
    }
  }
  pen.putImageData(picture, 0, 0);
  g.drawImage(sheet, (col0 - 0.5) * every, (row0 - 0.5) * every, cols * every, rows * every);
}

/** How much light falls on a slope: 1 on level ground, a tenth more where it looks to the north-west, and down to nothing the
 *  steeper it is. Most of it comes from above, for a map that turns with whoever looks at it has no lit side for long. */
export const lightOn = ([east, south]: Point): number => Math.max(0, (1 + 0.35 * (east + south)) / Math.hypot(1, east, south));

/** what a hill is as a picture, by the ground it is of: whatever is not named here is no open ground */
const HILLS: Partial<Record<LandKind, 'hill' | 'crag' | 'peak'>> = { grass: 'hill', moss: 'hill', earth: 'hill', rock: 'crag', ochre: 'crag', snow: 'peak' };
/** the ground of a hill is looked at in so many directions, half as far as it reaches and as far */
const ROUND_IT = 8;
/** and so many places are tried in a square, for land that rises in a narrow strip only */
const TRIES = 4;

/** The hills for a map that sets them up as pictures: one at most to every square of `every` metres, as large as `sizeOf` says by how
 *  steep it is there and by chance (0 to 1). There is one where the land rises by more than `steep` for each metre over the whole of the
 *  picture, and all of that is open ground: a step is no hill, and neither is the bank that a castle stands on. */
export function hills(piece: LandPiece, every: number, steep: number, sizeOf: (steep: number, by: number) => number): Stand[] {
  const open = (x: number, z: number) => HILLS[piece.kindAt(x, z)];
  const hillAt = (x: number, z: number, by: number): Stand | null => {
    const picture = open(x, z);
    if (!picture) return null;
    const size = sizeOf(Math.hypot(...piece.slopeAt(x, z)), by);
    if (Math.hypot(...piece.slopeAt(x, z, size / 2)) <= steep) return null;
    for (let i = 0; i < ROUND_IT; i++) {
      const angle = (i * TURN) / ROUND_IT;
      for (const far of [size / 2, size]) if (!open(x + Math.cos(angle) * far, z + Math.sin(angle) * far)) return null;
    }
    return { picture, x, z, size };
  };
  const stands: Stand[] = [];
  if (piece.level) return stands;
  strewn(piece.box, every, 0, (first, second, n) => {
    const col = Math.floor(first / every), row = Math.floor(second / every);
    for (let i = 0; i < TRIES; i++) {
      const hill = hillAt((col + chance(n + i * 7.3)) * every, (row + chance(n + i * 7.3 + 0.37)) * every, chance(n + 4));
      if (hill) { stands.push(hill); return; }
    }
  });
  return stands;
}

/* ---------- lines, and what is built ---------- */

/** a line through points as they are */
export function along(g: Pen, points: readonly Point[]): void {
  g.beginPath();
  points.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
}

/** all of the roads in one colour, and so much wider than they are */
export function roads(g: Pen, { ways }: LandPiece, colour: Fill, past = 0): void {
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = colour;
  for (const { line, half } of ways) {
    along(g, line);
    g.lineWidth = Math.max(0, 2 * half + past);
    g.stroke();
  }
}

/** what is built of these kinds, in the order it is on the piece */
export const builtOf = ({ built }: LandPiece, ...kinds: Built['kind'][]): Built[] => built.filter(({ kind }) => kinds.includes(kind));

/** the part of a box that these take up, or null if none of them is in it: what is only on them need not be strewn over all of it */
export function partWith({ minX, maxX, minZ, maxZ }: Box, built: readonly Built[]): Box | null {
  const all = boxOfPoints(built.flatMap(cornersOf)), part = { minX: Math.max(minX, all.minX), maxX: Math.min(maxX, all.maxX), minZ: Math.max(minZ, all.minZ), maxZ: Math.min(maxZ, all.maxZ) };
  return part.minX < part.maxX && part.minZ < part.maxZ ? part : null;
}

/** The plan of things that are built, all of them one shape, and `more` larger to every side. */
export function plan(built: readonly Built[], more = 0): Path2D {
  const shape = new Path2D();
  for (const { halfX, halfZ, ...at } of built) {
    cornersOf({ ...at, halfX: halfX + more, halfZ: halfZ + more }).forEach(([x, z], i) => (i ? shape.lineTo(x, z) : shape.moveTo(x, z)));
    shape.closePath();
  }
  return shape;
}

/** `draw` with nought in the middle of something that is built, and turned as it is: `long` is half its length, `wide` half its
 *  width, and its longer side goes from left to right */
export function upon(g: Pen, { x, z, turn, halfX, halfZ }: Built, draw: (long: number, wide: number) => void): void {
  const across = halfX < halfZ;
  g.save();
  g.translate(x, z);
  g.rotate((across ? Math.PI / 2 : 0) - turn);
  draw(across ? halfZ : halfX, across ? halfX : halfZ);
  g.restore();
}

/* ---------- a map that is laid of cells ---------- */

/** what one sees on a cell: what its ground is made of, or what stands on it */
export type Cell = LandKind | BuiltKind | 'road';

/** what is only an outline, and too fine for a cell */
const OUTLINES: readonly BuiltKind[] = ['pen', 'fence', 'site'];
/** what bars the way wherever there is any of it, what is a way itself, and what else is told from the ground beside it */
const BARS: readonly LandKind[] = ['hedge', 'wall'], WAYS: readonly LandKind[] = ['path', 'floor', 'earth'];
const WET: readonly LandKind[] = ['water', 'lava'], ROCK: readonly LandKind[] = ['rock', 'ochre'];
/** Points in a cell are looked at no farther apart than this (metres), and no more of them to a side. */
const LOOK = 0.6, LOOKS = 8;

/** What the ground of a cell is taken to be, by its upper left corner: what is in its middle, but for what is narrower than a cell and
 *  still says where one can go. A hedge or a wall is seen however little of it there is, unless a path goes through the middle; water
 *  if it is a third of the cell, unless there is an isle or a causeway in the middle; and a way through rock if it is a ninth, for half
 *  of a narrow one may lie in the next cell. */
function groundOf(piece: LandPiece, x: number, z: number, every: number): LandKind {
  const middle = piece.kindAt(x + every / 2, z + every / 2), many = Math.min(LOOKS, Math.ceil(every / LOOK)), seen = new Map<LandKind, number>();
  if (middle === 'path') return middle;
  for (let row = 0; row < many; row++) {
    for (let col = 0; col < many; col++) {
      const kind = piece.kindAt(x + ((col + 0.5) * every) / many, z + ((row + 0.5) * every) / many);
      if (BARS.includes(kind)) return kind;
      seen.set(kind, (seen.get(kind) ?? 0) + 1);
    }
  }
  if (WAYS.includes(middle)) return middle;
  const all = many * many, wet = WET.find((kind) => (seen.get(kind) ?? 0) * 3 >= all);
  if (wet || !ROCK.includes(middle)) return wet ?? middle;
  const [way] = [...seen].filter(([kind]) => ![...ROCK, ...WET, 'none'].includes(kind)).sort(([, a], [, b]) => b - a);
  return way && way[1] * 9 >= all ? way[0] : middle;
}
/** about half as wide as a shape is, by what it takes up and how long the way round it is */
function halfOf(corners: readonly Point[]): number {
  let twice = 0, round = 0;
  corners.forEach(([ax, az], i) => {
    const [bx, bz] = corners[(i + 1) % corners.length];
    twice += ax * bz - bx * az;
    round += Math.hypot(bx - ax, bz - az);
  });
  return Math.abs(twice) / 2 / round;
}

/** A piece of land in cells `every` metres wide, each of one thing all over: `each` for all that are seen on it, with its number to
 *  the east and to the south from the middle of the world, and a way to ask for those round it. Whatever is built is at least a cell
 *  wide, and so are a road and a moat. */
export function eachCell(piece: LandPiece, every: number, each: (col: number, row: number, cell: Cell, at: (col: number, row: number) => Cell) => void): void {
  const { minX, maxX, minZ, maxZ } = piece.box;
  const col0 = Math.floor(minX / every) - 1, row0 = Math.floor(minZ / every) - 1, cols = Math.ceil(maxX / every) + 1 - col0, rows = Math.ceil(maxZ / every) + 1 - row0;
  const all: Cell[] = [], narrow = piece.kinds.some((kind) => [...BARS, ...WET, ...ROCK].includes(kind));
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = (col0 + col) * every, z = (row0 + row) * every;
      all.push(narrow ? groundOf(piece, x, z, every) : piece.kindAt(x + every / 2, z + every / 2));
    }
  }
  /** one thing on every cell near (x, z) whose middle it covers */
  const lay = (cell: Cell, x: number, z: number, far: number, covers: (x: number, z: number) => boolean) => {
    const first = Math.max(0, Math.floor((x - far) / every) - col0), last = Math.min(cols - 1, Math.floor((x + far) / every) - col0);
    for (let row = Math.max(0, Math.floor((z - far) / every) - row0); row <= Math.min(rows - 1, Math.floor((z + far) / every) - row0); row++) {
      for (let col = first; col <= last; col++) if (covers((col0 + col + 0.5) * every, (row0 + row + 0.5) * every)) all[row * cols + col] = cell;
    }
  };
  for (const { kind, corners } of piece.patches) {
    const past = every / 2 - halfOf(corners);
    if (past <= 0 || ![...BARS, ...WET].includes(kind)) continue;
    const { minX: west, maxX: east, minZ: north, maxZ: south } = boxOfPoints(corners);
    lay(kind, (west + east) / 2, (north + south) / 2, Math.hypot(east - west, south - north) / 2 + past, (x, z) => (
      isWithin(corners, x, z) || corners.some((corner, i) => farFromLine(corner, corners[(i + 1) % corners.length], x, z) <= past)
    ));
  }
  for (const { line, half } of piece.ways) {
    const wide = Math.max(half, every / 2);
    line.slice(1).forEach((to, i) => {
      const from = line[i], long = Math.hypot(to[0] - from[0], to[1] - from[1]);
      lay('road', (from[0] + to[0]) / 2, (from[1] + to[1]) / 2, long / 2 + wide, (x, z) => farFromLine(from, to, x, z) <= wide);
    });
  }
  for (const kind of BUILT_KINDS) {
    if (OUTLINES.includes(kind)) continue;
    for (const b of builtOf(piece, kind)) {
      const halfX = Math.max(b.halfX, every / 2), halfZ = Math.max(b.halfZ, every / 2);
      lay(kind, b.x, b.z, Math.hypot(halfX, halfZ), (x, z) => { const own = worldToOwn(b, x, z); return Math.abs(own.u) <= halfX && Math.abs(own.v) <= halfZ; });
    }
  }
  const at = (col: number, row: number): Cell => all[(row - row0) * cols + col - col0];
  for (let row = 1; row < rows - 1; row++) for (let col = 1; col < cols - 1; col++) each(col0 + col, row0 + row, all[row * cols + col], at);
}

/** a size as one of a few, two of the finest lines from the next: what stands on a map is painted once in each */
export const stepped = (size: number, { thin }: MapScale): number => Math.max(1, Math.round(size / (2 * thin))) * 2 * thin;
