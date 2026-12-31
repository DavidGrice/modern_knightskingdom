import { boxOfPoints, type Box, type Built, type LandKind, type Way } from '@/lib/land';
import { clamp } from '@/lib/math';
import { memoEach } from '@/lib/memo';
import type { Point } from '@/lib/outlines';
import { along, builtOf, edged, filled, plan, roads, shapeOf, upon, within } from '../land';
import { BEAD_MARKS, chance, disc, emblem, letters, polygon, radial, ring, round, shaded, tint, TURN } from '../paint';
import type { MapStyle } from '../skin';

type Pen = CanvasRenderingContext2D;

const LEAD = '#08080c', CAME = '#6d7284';
/** the glass each kind of land is laid of: no two panes side by side are quite alike */
const GLASS: Readonly<Record<LandKind, readonly string[]>> = {
  none: ['#15133a', '#1a1846', '#110f2e'], grass: ['#1f9b58', '#27a862', '#178a4b', '#3bb06a'], earth: ['#c98a3c', '#b9772c', '#d69a4e'],
  sand: ['#f0d488', '#f6df9e', '#e8c673'], path: ['#ffe9a8', '#fff3cf', '#f6d98a'], floor: ['#f3cf7a', '#efc25e', '#f8dc98'], moss: ['#4b9640', '#58a248', '#408a38'],
  rock: ['#7a7f9c', '#6a6f8e', '#8c90ac'], ochre: ['#d0743a', '#bf632c', '#de8a50'], snow: ['#dfe9f6', '#cfdcf0', '#f0f5fb'], bank: ['#57bd6e', '#6cc97f', '#46ad5f'],
  water: ['#1b49c4', '#2a62e0', '#3f86ff', '#1540a8'], lava: ['#ff5a1f', '#ff8a2a', '#e03a12'], hedge: ['#0a5a35', '#0c6b3e', '#084a2c'], wall: ['#dfe9ef', '#c4d6e2', '#eef4f8'],
};
/** ...and where open land rises to a hill, and where that is steep */
const HILL = ['#8a6cc8', '#7a55bd', '#9a7ad4', '#6f4bb0'], TOP = ['#b79af0', '#a686e6'], FIELD = ['#f2a81d', '#f7bb3f', '#e89a12'], STONE = ['#dfe9ef', '#c4d6e2'];
const STEEP = .22, STEEPER = .8;
/** A pane of open land is so wide (metres), but neither less nor more than so many of the finest lines: from farther off there are fewer
 *  of them, and near by the land is still laid of glass. The tiles of a floor are smaller. */
const PANE = [15, 38, 110], TILE = [3, 18.6, 44], TILED: readonly LandKind[] = ['floor', 'wall'];
/** nothing is told of what is farther past the edge of a piece than so many metres, or so many of the finest lines */
const NEAR = 4, REACH = 8;
/** so far from a corner the edge of what has grown begins to bend (metres) */
const SOFT = .7;

/** what the light behind it makes of a colour: in the middle of a pane, and toward the lead */
const shades = memoEach((colour: string) => ({ bright: tint(colour, .36), glow: tint(colour, .7), dark: tint(colour, -.42) }));
/** a pane lit from behind: light in its middle, dark toward the lead */
function lit(g: Pen, x: number, z: number, r: number, colour: string): void {
  const { bright, dark } = shades(colour);
  g.fillStyle = radial(g, x, z, 0, r, [0, bright], [.6, colour], [1, dark]);
  g.fill();
}
/** a round one, like a drop */
function drop(g: Pen, x: number, z: number, r: number, colour: string, line: number): void {
  const { glow, dark } = shades(colour);
  disc(g, x, z, r + line, LEAD);
  disc(g, x, z, r, radial(g, x, z, 0, r, [0, glow], [.5, colour], [1, dark]));
}
const oneOf = (colours: readonly string[], n: number): string => colours[Math.floor(chance(n) * colours.length)];
const far = ([ax, az]: Point, [bx, bz]: Point): number => Math.hypot(bx - ax, bz - az);

/** where the corners of the panes are, by their column and row */
type Net = (col: number, row: number) => Point;
/** panes `every` metres wide, or nearly: each corner stands a little off its place, and always at the same one */
const loose = (every: number): Net => (col, row) => {
  const n = col * 31.17 + row * 57.43;
  return [(col + (chance(n) - .5) * .62) * every, (row + (chance(n + .37) - .5) * .62) * every];
};
/** panes that are cut to fit between four corners: only what is inside of them stands off its place, by so much of a pane */
const fitted = ([a, b, c, d]: readonly Point[], cols: number, rows: number, off: number): Net => (col, row) => {
  const n = a[0] + a[1] + col * 31.17 + row * 57.43, u = (col + (col % cols && (chance(n) - .5) * off)) / cols, v = (row + (row % rows && (chance(n + .37) - .5) * off)) / rows;
  const between = (i: 0 | 1) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v;
  return [between(0), between(1)];
};
/** Lays panes from one column and row of a net to another, each in the colour that it has where its middle is, and gives the lead between. */
function glazed(g: Pen, net: Net, [col0, col1, row0, row1]: readonly number[], colourAt: (x: number, z: number, n: number) => string): Path2D {
  const lead = new Path2D();
  for (let row = row0; row < row1; row++) {
    for (let col = col0; col < col1; col++) {
      const corners = [net(col, row), net(col + 1, row), net(col + 1, row + 1), net(col, row + 1)], [a, b, c, d] = corners;
      const x = (a[0] + b[0] + c[0] + d[0]) / 4, z = (a[1] + b[1] + c[1] + d[1]) / 4;
      polygon(g, corners);
      lit(g, x, z, Math.max(far(a, c), far(b, d)) * .57, colourAt(x, z, col * 17.31 + row * 41.77));
      if (row > row0) { lead.moveTo(...a); lead.lineTo(...b); }
      if (col > col0) { lead.moveTo(...a); lead.lineTo(...d); }
    }
  }
  return lead;
}
/** A round place is a rose window: a hub, and rings of petals round it, eight more in each. */
function rose(g: Pen, x: number, z: number, r: number, rings: number, [one, , other]: readonly string[]): Path2D {
  const lead = new Path2D(), wide = r / (rings + .5), at = (angle: number, out: number): Point => [x + Math.cos(angle) * out, z + Math.sin(angle) * out];
  for (let i = 1; i <= rings; i++) {
    const many = 8 * i, from = (i - .5) * wide, to = (i + .5) * wide;
    round(many, (angle, n) => {
      const on = angle + TURN / many;
      g.beginPath();
      g.arc(x, z, to, angle, on);
      g.arc(x, z, from, on, angle, true);
      g.closePath();
      lit(g, ...at((angle + on) / 2, i * wide), .66 * wide, n % 2 ? one : other);
      lead.moveTo(...at(angle, from));
      lead.lineTo(...at(angle, to));
    });
    lead.moveTo(x + from, z);
    lead.arc(x, z, from, 0, TURN);
  }
  g.beginPath();
  g.arc(x, z, wide / 2, 0, TURN);
  lit(g, x, z, wide * .55, other);
  return lead;
}
/** the middle of a round place, and how far it reaches from there, or null for one with corners */
function roundOf(corners: readonly Point[]): readonly [x: number, z: number, r: number] | null {
  const { minX, maxX, minZ, maxZ } = boxOfPoints(corners), x = (minX + maxX) / 2, z = (minZ + maxZ) / 2, r = (maxX - minX) / 2;
  return corners.length > 8 && corners.every((corner) => Math.abs(far(corner, [x, z]) - r) < .04 * r) ? [x, z, r] : null;
}

/** how far something reaches from its one side to the other */
const acrossOf = (points: readonly Point[]): number => { const { minX, maxX, minZ, maxZ } = boxOfPoints(points); return Math.max(maxX - minX, maxZ - minZ); };
/** a hole in the ground of a kind goes round the other way */
const isHole = (points: readonly Point[]): boolean => points.reduce((sum, [x, z], i) => { const [a, b] = points[(i + 1) % points.length]; return sum + x * b - a * z; }, 0) < 0;

/** where one is on a line after so many metres */
function spotOn(line: readonly Point[], gone: number): Point {
  let left = gone;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], long = far(line[i - 1], line[i]), share = left / long;
    if (long && share <= 1) return [ax + (bx - ax) * share, az + (bz - az) * share];
    left -= long;
  }
  return line[line.length - 1];
}
/** A road is a ribbon of panes, each about twice as long as it is wide, light and lighter by turns. The first and the last of them are as
 *  long as wide: that one is the pane in the middle of a crossing. */
function ribbon(g: Pen, { line, half }: Way, box: Box, least: number, lead: number): void {
  const all = line.slice(1).reduce((sum, to, i) => sum + far(line[i], to), 0), run = all - 2 * half;
  if (run <= 0) return;
  const many = 2 * Math.max(0, Math.round((run / Math.max(least, 3.6 * half) - 1) / 2)) + 1, long = run / many;
  along(g, line);
  g.lineWidth = 2 * half;
  for (let i = 0; i < many; i++) {
    const [x, z] = spotOn(line, half + (i + .5) * long), r = Math.max(long / 2, half);
    if (x + r + half < box.minX || x - r - half > box.maxX || z + r + half < box.minZ || z - r - half > box.maxZ) continue;
    const colour = i % 2 ? '#fff3cf' : '#f6d98a', { bright, dark } = shades(colour);
    g.setLineDash([long, all]);
    g.lineDashOffset = -half - i * long;
    g.strokeStyle = radial(g, x, z, 0, r * 1.5, [0, bright], [.5, colour], [1, dark]);
    g.stroke();
  }
  g.setLineDash([lead, long - lead]);
  g.lineDashOffset = lead / 2 - half;
  g.strokeStyle = LEAD;
  g.stroke();
  g.setLineDash([]);
  g.lineDashOffset = 0;
}
/** A tree near by is a leaf of tracery: lobes round a hub, with the light in the middle of it. */
function foil(g: Pen, x: number, z: number, r: number, colour: string, line: number, from: number): void {
  const { glow, dark } = shades(colour), lobes = 6, at = (angle: number, out: number): Point => [x + Math.cos(angle) * out, z + Math.sin(angle) * out];
  g.beginPath();
  round(lobes, (angle) => g.arc(...at(angle, r * .56), r * .46, angle - 1.18, angle + 1.18), from);
  g.closePath();
  g.lineWidth = 2 * line;
  g.strokeStyle = LEAD;
  g.stroke();
  g.fillStyle = radial(g, x, z, 0, r, [0, glow], [.5, colour], [1, dark]);
  g.fill();
  g.beginPath();
  round(lobes, (angle) => { g.moveTo(...at(angle, r * .3)); g.lineTo(...at(angle, r * .74)); }, from + TURN / lobes / 2);
  g.moveTo(x + r * .3, z);
  g.arc(x, z, r * .3, 0, TURN);
  g.lineWidth = line * .8;
  g.stroke();
}

/** four petals, the shape this style looks through (its reticle) */
function petals(g: Pen, r: number): void {
  const out = r * .5, bow = r * .52;
  g.beginPath();
  round(4, (angle) => g.arc(Math.cos(angle) * out, Math.sin(angle) * out, bow, angle - Math.PI * .72, angle + Math.PI * .72), -Math.PI / 2);
  g.closePath();
}
/** a cut stone in its setting, and its own light round it */
function jewel(g: Pen, path: () => void, r: number, colour: string): void {
  shaded(g, colour, 5, () => { path(); g.fillStyle = colour; g.fill(); });
  path();
  g.lineJoin = 'round';
  g.lineWidth = 2.6;
  g.strokeStyle = LEAD;
  g.stroke();
  g.fillStyle = radial(g, 0, 0, 0, r, [0, '#ffffff'], [.42, colour], [1, tint(colour, -.35)]);
  g.fill();
}
/** a round pane with a mark in it */
function roundel(g: Pen, mark: Parameters<typeof emblem>[1], ground: string, colour: string): void {
  disc(g, 0, 0, 9.6, LEAD);
  ring(g, 0, 0, 8.4, .8, CAME);
  g.beginPath();
  g.arc(0, 0, 7.2, 0, TURN);
  lit(g, 0, 0, 7.6, ground);
  emblem(g, mark, 0, 0, 9, colour);
}
const flower = (g: Pen, r: number) => {
  g.beginPath();
  round(8, (angle) => { g.moveTo(0, 0); g.ellipse(Math.cos(angle) * r * .55, Math.sin(angle) * r * .55, r * .5, r * .23, angle, 0, TURN); });
};

/** the petals of the ring, one to every thirty degrees from north on */
const RUBY = ['#ff9a90', '#c8172f', '#5a0514'], COBALT = ['#7fb2ff', '#1b49c4', '#0a1d66'], PETALS = [RUBY, COBALT, ['#ffe48f', '#e0940f', '#7a4004'], ['#7df0ac', '#0f9152', '#043a22'], ['#cfa6ff', '#6c2fb4', '#2a0d57'], COBALT];
const PEARL = ['#ffffff', '#d9e6ea', '#8aa0ab'], SUNLIT = ['#fffef0', '#ffe27a', '#ffb52a'], MOONLIT = ['#ffffff', '#cfe0ff', '#7f9be0'];

/** Rose Window: a land of colored glass with the light behind it. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { box } = piece, { thin } = scale, near = Math.max(NEAR, REACH * thin), sizeOf = ([metres, least, most]: readonly number[]) => clamp(metres, least * thin, most * thin);
    const every = sizeOf(PANE), wide = .049 * every + thin;
    /** the lead round something that reaches so far from its middle */
    const came = (half: number) => Math.min(wide, .3 * half + thin);
    const outline = (lines: readonly (readonly Point[])[], soft = 1.5 * thin) => shapeOf(lines.map((points) => ({ points: [...points], closed: true })), soft);
    g.lineJoin = g.lineCap = 'round';

    const layers = piece.layers(), ground = layers.filter(({ over }) => !over), meadows = ground.filter(({ kind }) => kind === 'grass' || kind === 'moss');
    const isOpen = (kind: LandKind) => meadows.some((one) => one.kind === kind);
    const hillAt = (x: number, z: number) => { const steep = piece.level ? 0 : Math.hypot(...piece.slopeAt(x, z, every / 2)); return steep > STEEPER ? TOP : steep > STEEP ? HILL : null; };
    /** the colour of a pane by where it is: open land is one sheet of glass, purple where it rises */
    const glass = (kind: LandKind) => (x: number, z: number, n: number) => oneOf(
      isOpen(kind) ? hillAt(x, z) ?? GLASS[piece.kindAt(x, z) === 'moss' ? 'moss' : 'grass'] : GLASS[kind], n + Math.round(x) + Math.round(z),
    );
    const sizeIn = (kind: LandKind) => (TILED.includes(kind) ? sizeOf(TILE) : kind === 'water' ? .7 * every : kind === 'path' ? .4 * every : every);
    /** all of the box laid of one kind */
    const lay = (kind: LandKind) => {
      const size = sizeIn(kind), tiled = TILED.includes(kind), first = (at: number) => Math.floor(at / size) - 1, past = (at: number) => Math.ceil(at / size) + 1;
      const lead = glazed(g, tiled ? (col, row) => [col * size, row * size] : loose(size), [first(box.minX), past(box.maxX), first(box.minZ), past(box.maxZ)], glass(kind));
      edged(g, lead, LEAD, (tiled ? .6 : .85) * wide);
    };
    /** What is seen whole has panes cut to its own measure: a round place is a rose window, and a small one a single pane. Gives its shape, and
     *  how broad the lead round it is. */
    const cutTo = (points: readonly Point[], kind: LandKind): [shape: Path2D, line: number] => {
      const { minX, maxX, minZ, maxZ } = boxOfPoints(points), middle = roundOf(points), shape = outline([points]);
      const corners: readonly Point[] = points.length === 4 ? points : [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]];
      const long = far(corners[0], corners[1]), high = far(corners[1], corners[2]), half = Math.min(long, high) / 2, line = came(half);
      const cell = Math.min(sizeIn(kind), Math.max((middle ? .6 : 4.4) * half, 17 * thin)), many = (side: number) => Math.max(1, Math.round(side / cell));
      within(g, shape, () => {
        const net = fitted(corners, many(long), many(high), TILED.includes(kind) ? 0 : .5);
        const lead = middle ? rose(g, ...middle, Math.max(0, Math.round(middle[2] / cell - .5)), GLASS[kind]) : glazed(g, net, [0, many(long), 0, many(high)], glass(kind));
        edged(g, lead, LEAD, .85 * line);
      });
      return [shape, line];
    };
    ground.forEach((layer, i) => {
      const { kind } = layer;
      if (isOpen(kind) && layer !== meadows[0]) return; // (all of it is laid at once)
      if (!i) { lay(kind); return; } // (what lies lowest goes on beneath the rest)
      const shape = outline((isOpen(kind) ? meadows : [layer]).flatMap(({ areas }) => areas).filter((points) => acrossOf(points) >= near), Math.max(SOFT, 1.5 * thin));
      within(g, shape, () => lay(kind));
      if (kind !== 'bank') edged(g, shape, LEAD, wide);
    });
    // (a small spot is one pane, and what is hardly wider than the lead round it is left out)
    for (const { kind, areas } of ground) {
      for (const spot of areas) {
        const { minX, maxX, minZ, maxZ } = boxOfPoints(spot), across = Math.max(maxX - minX, maxZ - minZ);
        if (across >= near || across < 4 * thin || isHole(spot) || (isOpen(kind) && isOpen(piece.kindAt((minX + maxX) / 2, minZ - (maxZ - minZ) / 2)))) continue;
        const [edge, line] = cutTo(spot, kind);
        edged(g, edge, LEAD, line);
      }
    }
    for (const { kind, areas, ends } of layers.filter(({ over }) => over)) {
      const cuts = areas.toSorted((a, b) => a.length - b.length).map((points) => cutTo(points, kind));
      if (ends) edged(g, shapeOf(ends, 1.5 * thin), LEAD, Math.min(...cuts.map(([, line]) => line)));
      else for (const [edge, line] of cuts) edged(g, edge, LEAD, line);
    }

    const trees = piece.fewerTrees(20 * thin).map(({ x, z, r }) => ({ x, z, r, size: Math.max(r, 6.5 * thin) * (.85 + chance(x + z) * .3) })), shade = new Path2D();
    for (const { x, z, r, size } of trees) {
      const under = Math.min(1.3 * size + 2 * thin, r + .9 * near);
      shade.moveTo(x + under, z);
      shade.arc(x, z, under, 0, TURN);
    }
    filled(g, shade, 'rgba(4,52,30,.5)');

    /** something built as a row of panes, each at least so long, or so many times as long as wide */
    const row = (b: Built, colours: readonly string[], least: number, times = 3.2) => upon(g, b, (half, deep) => {
      const high = Math.max(deep, 1.2 * thin), line = came(high), many = Math.max(1, Math.round((2 * half) / Math.max(least, times * high))), part = (2 * half) / many;
      g.beginPath();
      g.rect(-half, -high, 2 * half, 2 * high);
      g.lineWidth = 2 * line;
      g.strokeStyle = LEAD;
      g.stroke();
      for (let i = 0; i < many; i++) {
        g.beginPath();
        g.rect(-half + i * part, -high, part, 2 * high);
        lit(g, -half + (i + .5) * part, 0, Math.max(part, high) * 1.1, colours[i % colours.length]);
        if (!i) continue;
        g.beginPath();
        g.moveTo(-half + i * part, -high);
        g.lineTo(-half + i * part, high);
        g.lineWidth = .8 * Math.min(line, came(part / 2));
        g.stroke();
      }
    });
    for (const b of builtOf(piece, 'field')) row(b, FIELD, 16 * thin, 0);
    const pens = plan(builtOf(piece, 'pen'));
    edged(g, pens, LEAD, 5.4 * thin);
    edged(g, pens, '#ffe07a', 2.6 * thin);
    // (the ends of the roads that meet at a crossing are one pane, so all of them are laid at once)
    roads(g, piece, LEAD, 2 * wide);
    roads(g, piece, '#f6d98a');
    g.lineCap = 'butt';
    for (const way of piece.ways) ribbon(g, way, box, 17 * thin, .8 * wide);
    g.lineCap = 'round';

    /** a pane as long and wide as something that is built */
    const one = (b: Built, colour: string, more = 0, line = came(Math.min(b.halfX, b.halfZ))) => {
      const shape = plan([b], more), r = Math.hypot(b.halfX, b.halfZ) + more, { bright, dark } = shades(colour);
      edged(g, shape, LEAD, 2 * line);
      filled(g, shape, radial(g, b.x, b.z, 0, r, [0, bright], [.55, colour], [1, dark]));
    };
    for (const b of builtOf(piece, 'bridge', 'dock')) row(b, ['#d9963a', '#c47f28'], 9 * thin, 0);
    for (const b of builtOf(piece, 'brick')) one(b, '#d01f36');
    const sites = plan(builtOf(piece, 'site'));
    filled(g, sites, 'rgba(255,224,122,.35)');
    edged(g, sites, '#ffe07a', 1.4 * thin);

    for (const { x, z, size } of trees) {
      const n = chance(x * 1.3 + z), colour = n > .5 ? '#35d07f' : '#23b56a', line = .6 * came(size);
      if (size > 22 * thin) foil(g, x, z, size, colour, line, n * TURN);
      else drop(g, x, z, size, colour, line);
    }
    for (const b of builtOf(piece, 'fence')) row(b, ['#e0a040', '#f0bc62'], 7 * thin);
    for (const b of builtOf(piece, 'house')) {
      one(b, '#d01f36');
      upon(g, b, (long, half) => { g.beginPath(); g.moveTo(-long, 0); g.lineTo(long, 0); g.lineWidth = .8 * came(half); g.strokeStyle = LEAD; g.stroke(); });
    }
    for (const b of builtOf(piece, 'tent', 'engine')) {
      const r = Math.max(b.halfX, b.halfZ, 3.6 * thin);
      polygon(g, [[b.x, b.z - r * 1.2], [b.x + r * 1.2, b.z], [b.x, b.z + r * 1.2], [b.x - r * 1.2, b.z]]);
      g.lineWidth = 2 * came(r);
      g.strokeStyle = LEAD;
      g.stroke();
      lit(g, b.x, b.z, r * 1.2, b.kind === 'tent' ? '#ffb52a' : '#a05ae0');
    }
    for (const b of builtOf(piece, 'wall')) row(b, STONE, 12 * thin);
    for (const b of builtOf(piece, 'gate')) one(b, '#ffb52a', .8 * thin);
    for (const b of builtOf(piece, 'tower')) { const r = Math.max(b.halfX, b.halfZ, 4 * thin); drop(g, b.x, b.z, r, '#3f86ff', came(r)); }
    for (const b of builtOf(piece, 'keep')) {
      const r = Math.max(Math.min(b.halfX, b.halfZ), 7 * thin);
      one({ ...b, halfX: Math.max(b.halfX, r), halfZ: Math.max(b.halfZ, r) }, '#f2a81d');
      upon(g, b, () => { polygon(g, [[0, -r], [r, 0], [0, r], [-r, 0]]); lit(g, 0, 0, r, '#fff0a8'); g.lineWidth = .8 * came(r); g.strokeStyle = LEAD; g.stroke(); });
    }
  },

  signs: {
    folk: (g) => jewel(g, () => { g.beginPath(); g.arc(0, 0, 3.6, 0, TURN); }, 3.8, '#ffe9b0'),
    ally: (g) => jewel(g, () => { g.beginPath(); g.roundRect(-4.2, -4.2, 8.4, 8.4, 1.4); }, 5.6, '#4f93ff'),
    foe: (g) => jewel(g, () => polygon(g, [[0, -7], [5, -1], [0, 7.4], [-5, -1]]), 6.4, '#ff2f3f'),
    goal(g) {
      shaded(g, '#ffd25a', 6, () => { flower(g, 8.6); g.fillStyle = '#ffe07a'; g.fill(); });
      flower(g, 8.6);
      g.lineWidth = 2.6;
      g.strokeStyle = LEAD;
      g.stroke();
      g.fillStyle = '#ffe07a';
      g.fill();
      g.lineWidth = .8;
      g.stroke();
      disc(g, 0, 0, 2.2, '#fffbe0');
    },
    you(g) {
      const arrow = () => polygon(g, [[0, -10.4], [6.4, 7], [0, 3.2], [-6.4, 7]]);
      shaded(g, '#ffffff', 6, () => { arrow(); g.fillStyle = '#ffffff'; g.fill(); });
      arrow();
      g.lineJoin = 'round';
      g.lineWidth = 3;
      g.strokeStyle = LEAD;
      g.stroke();
      g.fillStyle = '#ffffff';
      g.fill();
      g.beginPath();
      g.moveTo(0, -10);
      g.lineTo(0, 3);
      g.lineWidth = 1.1;
      g.stroke();
    },
  },
  pin: (g, mark, hostile) => roundel(g, mark, hostile ? '#d01f36' : '#1d2560', hostile ? '#ffffff' : '#ffe49a'),
  find(g, mark) {
    emblem(g, mark, 0, 0, 9.5, LEAD, 8);
    emblem(g, mark, 0, 0, 9.5, '#ffffff', 2);
  },
  marked(g, strength) { // (a rosette of ruby round it)
    g.globalAlpha *= strength;
    g.lineJoin = 'round';
    for (const [wide, colour] of [[3.6, LEAD], [1.7, '#ff5a5e']] as const) { petals(g, 11); g.lineWidth = wide; g.strokeStyle = colour; g.stroke(); }
  },

  dial(g, hour) {
    const light = hour ? Math.round(hour.bearing / 30) % 12 : -1;
    ring(g, 0, 0, 121, 40, LEAD);
    round(12, (angle, i) => {
      const at = (off: number, far: number): Point => [Math.cos(angle + (off * TURN) / 360) * far, Math.sin(angle + (off * TURN) / 360) * far], [x, y] = at(0, 117);
      const [bright, colour, dark] = i === light ? (hour?.night ? MOONLIT : SUNLIT) : PETALS[i % 6];
      const petal = () => {
        const [a, b, c, d, e, f] = [at(-14.2, 103), at(-14.6, 124), at(-9, 137), at(0, 141), at(9, 137), at(14.6, 124)];
        g.beginPath();
        g.moveTo(...a);
        g.lineTo(...b);
        g.quadraticCurveTo(...c, ...d);
        g.quadraticCurveTo(...e, ...f);
        g.lineTo(...at(14.2, 103));
        g.closePath();
      };
      if (i === light) shaded(g, colour, 9, () => { petal(); g.fillStyle = colour; g.fill(); });
      petal();
      g.fillStyle = radial(g, x, y, 0, 27, [0, bright], [.55, colour], [1, dark]);
      g.fill();
      g.lineJoin = 'round';
      g.lineWidth = 4;
      g.strokeStyle = LEAD;
      g.stroke();
      if (i % 3 === 0) return;
      const pearl = i === light ? (hour?.night ? COBALT : RUBY) : PEARL, r = i === light ? 8 : 6;
      disc(g, x, y, r + 1.1, LEAD);
      disc(g, x, y, r, radial(g, x - 1, y - 1, 0, r * 1.2, [0, pearl[0]], [.55, pearl[1]], [1, pearl[2]]));
    }, -Math.PI / 2);
    ring(g, 0, 0, 100.5, 1, CAME);
  },
  letter(g, wind) {
    disc(g, 0, 0, 14.4, LEAD);
    ring(g, 0, 0, 13.6, .9, CAME);
    disc(g, 0, 0, 12, '#0d1230');
    letters(g, wind, 0, 1.2, '600 24px "Grenze Gotisch"', '#ffe49a');
  },
  bead(g, what) {
    const mark = BEAD_MARKS[what];
    if (what === 'goal') { map.signs.goal(g); return; }
    if (!mark) { map.signs.foe(g); return; }
    shaded(g, what === 'raid' ? '#ff2f3f' : '#3f86ff', 5, () => disc(g, 0, 0, 9, LEAD));
    roundel(g, mark, what === 'raid' ? '#d01f36' : '#2a62e0', '#ffffff');
  },
};
