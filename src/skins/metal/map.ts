import type { Box, Built, LandKind, LandPiece } from '@/lib/land';
import { linesAt, type Field, type Point } from '@/lib/outlines';
import { along, builtOf, dashed, edged, filled, flood, hatched, laid, plan, roads, shapeOf, stepped, upon, within } from '../land';
import { at, BEAD_MARKS, conic, disc, emblem, hoop, letters, linear, polygon, rays, ring, shaded, star, TURN } from '../paint';
import type { MapStyle, HourOnRing } from '../skin';

type Pen = CanvasRenderingContext2D;

const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#030406', grass: '#12161f', earth: '#1b1b26', sand: '#272632', path: '#232a39', floor: '#242b3e', moss: '#131c24', rock: '#1b202b',
  ochre: '#261d1d', snow: '#333c4e', bank: '#151d2c', water: '#203b70', lava: '#8a2f16', hedge: '#2c3843', wall: '#929cad',
};
/** what is drawn round a kind: on black steel its colour alone does not tell a rock from the earth before it */
const EDGE: Partial<Record<LandKind, string>> = {
  earth: 'rgba(170,179,194,.2)', sand: 'rgba(170,179,194,.25)', snow: 'rgba(170,179,194,.25)', path: 'rgba(170,179,194,.4)', floor: 'rgba(170,179,194,.4)', rock: 'rgba(170,179,194,.55)', ochre: 'rgba(170,179,194,.55)', hedge: '#8a97a6',
};
/** what is seen within its edge, so many lines wide, and what is etched into it: so many metres apart, at an angle */
const RIM: Partial<Record<LandKind, [number, string]>> = { water: [3, '#4a7fd0'], lava: [3, '#ff9a4a'], wall: [3, '#e6eaf1'], hedge: [3, 'rgba(138,151,166,.3)'] };
const ETCHED: Partial<Record<LandKind, [number, number, string][]>> = {
  water: [[1.2, -.12, 'rgba(140,190,255,.32)']], lava: [[1.2, -.12, 'rgba(255,200,110,.6)']], wall: [[1.2, -.8, 'rgba(230,234,241,.16)']],
  hedge: [[1.2, .8, 'rgba(5,6,10,.3)'], [1.2, -.8, 'rgba(5,6,10,.3)']],
};
const BLACK = '#05060a', STEEL = '#aab3c2', PALE = '#e6eaf1', HOT = '#ffd37a', FOE = '#ff6a2b';
/** What lies on the land or rises straight from it: no line of the land itself runs over that. */
const LAID: readonly LandKind[] = ['floor', 'water', 'lava', 'hedge', 'wall'];

/** The lines of a plan, so many metres apart. (None goes through the very middle of the world, where the signs of the legend are.) */
function ruled(g: Pen, { minX, maxX, minZ, maxZ }: Box, every: number): void {
  g.beginPath();
  for (let x = (Math.floor(minX / every) + .5) * every; x < maxX + every; x += every) { g.moveTo(x, minZ - 1); g.lineTo(x, maxZ + 1); }
  for (let z = (Math.floor(minZ / every) + .5) * every; z < maxZ + every; z += every) { g.moveTo(minX - 1, z); g.lineTo(maxX + 1, z); }
}

/** A height line stands for so many metres, near by for half as many, and low land has still more of them: the hills of the homestead
 *  are no higher than the first. */
const RISE = 6, LOW_RISE = 1.5;
function heightLines(piece: LandPiece, every: number): ReturnType<LandPiece['heightLines']> {
  const { minX, minZ } = piece.box, lines = piece.heightLines(every), lowest = lines[0]?.height ?? piece.heightAt(minX, minZ);
  return lowest > RISE ? lines : [...lines, ...piece.heightLines(LOW_RISE).filter(({ height }) => height < RISE && height % every)];
}

/** so far round itself a place is compared with the land, and read off so many metres from the next */
const ROUND = 16, EVERY = 3, ROUND_IT = Array.from({ length: 8 }, (_, i): Point => [Math.cos((i * TURN) / 8) * ROUND, Math.sin((i * TURN) / 8) * ROUND]);
/** How much of a top a place is: 1 where the land falls away from it to all sides, and nothing on a slope or a plain. */
function topAt(piece: LandPiece, x: number, z: number): number {
  const high = piece.heightAt(x, z);
  let sum = 0, lowest = high, highest = high;
  for (const [dx, dz] of ROUND_IT) {
    const there = piece.heightAt(x + dx, z + dz) || high;
    sum += there;
    lowest = Math.min(lowest, there);
    highest = Math.max(highest, there);
  }
  return (high - sum / ROUND_IT.length) / (highest - lowest + 1);
}
/** The hearts of the hills, and the ridges. (Nought all round a piece, so that their outlines are closed.) */
function hearts(piece: LandPiece): Path2D {
  const { minX, maxX, minZ, maxZ } = piece.box, col0 = Math.floor(minX / EVERY) - 2, row0 = Math.floor(minZ / EVERY) - 2;
  const cols = Math.ceil(maxX / EVERY) + 3 - col0, rows = Math.ceil(maxZ / EVERY) + 3 - row0, at = new Float32Array(cols * rows);
  for (let row = 1; row < rows - 1; row++) for (let col = 1; col < cols - 1; col++) at[row * cols + col] = topAt(piece, (col0 + col) * EVERY, (row0 + row) * EVERY);
  const field: Field = { x0: col0 * EVERY, y0: row0 * EVERY, step: EVERY, cols, rows, at };
  return shapeOf(linesAt(field, .5), EVERY);
}

/** a plate of steel, or of steel in the fire, lit from the north */
function plate(g: Pen, b: Built, thin: number, [light, middle, dark]: readonly [string, string, string]): void {
  const shape = plan([b]), high = Math.abs(Math.sin(b.turn)) * b.halfX + Math.abs(Math.cos(b.turn)) * b.halfZ;
  filled(g, shape, linear(g, b.x, b.z - high, b.x, b.z + high, [0, light], [.5, middle], [1, dark]));
  edged(g, shape, BLACK, 1.2 * thin);
}
const COLD = ['#dfe5ee', '#6e7788', '#3a414f'] as const, HEATED = ['#f7dc8c', '#d2742e', '#7a2a5a'] as const;

/** `r` from its middle to its points */
const gem = (g: Pen, r: number) => polygon(g, [[0, -r], [r * .7, 0], [0, r], [-r * .7, 0]]);
const spike = (g: Pen, r: number) => star(g, 0, 0, 4, r, r * .3);
/** a sheet of steel with its corners cut off */
const cut = (g: Pen, r: number) => polygon(g, [[-r, -r * .45], [-r * .45, -r], [r * .45, -r], [r, -r * .45], [r, r * .45], [r * .45, r], [-r * .45, r], [-r, r * .45]]);
function forged(g: Pen, colour: string, halo?: string): void {
  if (halo) shaded(g, halo, 5, () => { g.fillStyle = colour; g.fill(); });
  g.fillStyle = colour;
  g.fill();
  g.lineWidth = 1;
  g.lineJoin = 'round';
  g.strokeStyle = BLACK;
  g.stroke();
}
const sign = (g: Pen, mark: Parameters<typeof emblem>[1], r: number, colour: string) => {
  cut(g, r);
  forged(g, '#12151c');
  cut(g, r - 1.2);
  g.lineWidth = .9;
  g.strokeStyle = colour;
  g.stroke();
  emblem(g, mark, 0, 0, r * 1.3, colour);
};

/** where a bearing is on a ring, from its middle (degrees, as a clock goes from north) */
const onRing = (bearing: number, r: number) => [Math.sin((bearing * TURN) / 360) * r, -Math.cos((bearing * TURN) / 360) * r] as const;

/** The way the light has come since it rose in the east: steel that grows hotter by day, and by night colder. */
function wayOfLight(g: Pen, { bearing, night }: NonNullable<HourOnRing>): void {
  const from = 0, to = ((bearing - 90) * TURN) / 360, share = Math.max(.001, to / TURN);
  const [a, b, c, d] = night ? ['#1d2440', '#4a4f9c', '#8f9fe6', '#eef4ff'] : ['#2e5fb8', '#8c46b4', '#d2742e', '#f7dc8c'];
  g.beginPath();
  g.arc(0, 0, 116.5, from, to);
  g.lineWidth = 4;
  g.strokeStyle = conic(g, 0, 0, 0, [0, a], [share * .4, b], [share * .7, c], [share, d], [Math.min(1, share + .001), d]);
  g.stroke();
}
/** and where it stands now */
function light(g: Pen, { bearing, night }: NonNullable<HourOnRing>): void {
  polygon(g, [onRing(bearing, 124), onRing(bearing + 5, 104), onRing(bearing, 108), onRing(bearing - 5, 104)]);
  forged(g, night ? '#eef4ff' : '#fff1c4', night ? '#8f9fe6' : '#ffb347');
}
/** a blade that points outwards, from the ring's inner edge to `tip` */
function blade(g: Pen, tip: number): void {
  g.beginPath();
  g.moveTo(0, -tip);
  g.bezierCurveTo(4, -124, 12, -114, 24, -107);
  g.bezierCurveTo(12, -108, 5, -104, 0, -94);
  g.bezierCurveTo(-5, -104, -12, -108, -24, -107);
  g.bezierCurveTo(-12, -114, -4, -124, 0, -tip);
  g.closePath();
  g.fillStyle = linear(g, 0, -tip, 0, -94, [0, '#f6f8fb'], [.35, '#9aa3b1'], [.55, '#2a2f3a'], [1, '#8b94a3']);
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = BLACK;
  g.stroke();
}

/** Neo-Medieval Metal: a chart for the night, bright lines on black steel, and blades about it. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { box } = piece, { thin } = scale, layers = [...laid(piece, scale)];
    /** how wide a line is, by the finest: near by as wide as so many metres, up to twice as much */
    const line = (fine: number, metres: number) => Math.min(Math.max(fine * thin, metres), 2 * fine * thin);
    flood(g, box, GROUND[piece.kinds[0]]);
    g.lineCap = g.lineJoin = 'round';
    const lay = ([kind, shape, edge]: (typeof layers)[number]) => {
      if (kind === 'wall') filled(g, shape, BLACK, 1.5 * thin);
      filled(g, shape, GROUND[kind], thin / 2);
      const colour = EDGE[kind], [wide, rim] = RIM[kind] ?? [0, ''];
      if (colour) edged(g, edge, colour, line(1, .3));
      if (wide) within(g, shape, () => {
        for (const [every, angle, etched] of ETCHED[kind] ?? []) {
          hatched(g, box, Math.max(every, 9 * thin), angle);
          g.strokeStyle = etched;
          g.lineWidth = line(1.8, .6);
          g.stroke();
        }
        edged(g, edge, rim, wide * thin);
      });
    };
    const isLaid = ([kind, , , over]: (typeof layers)[number]) => over || LAID.includes(kind);
    for (const one of layers) if (!isLaid(one)) lay(one);

    for (const [every, colour] of [[10, 'rgba(130,145,190,.11)'], [50, 'rgba(130,145,190,.24)']] as const) {
      ruled(g, box, thin > .6 ? 5 * every : every); // (a whole world has fewer)
      g.lineWidth = line(1, .3);
      g.strokeStyle = colour;
      g.stroke();
    }
    g.lineWidth = line(1.3, .4);
    // (every other line is fainter where they are close together: on a whole world, and near by)
    const isFar = thin > .6, main = isFar ? 2 * RISE : RISE;
    for (const { points, closed, height } of piece.level ? [] : isFar ? piece.heightLines(RISE) : heightLines(piece, thin > .19 ? RISE : RISE / 2)) {
      along(g, points);
      if (closed) g.closePath();
      g.strokeStyle = `rgba(176,110,214,${height > RISE && height % main ? .28 : Math.min(.65, .42 + Math.abs(height) * .003)})`;
      g.stroke();
    }
    if (!piece.level) {
      const tops = hearts(piece);
      filled(g, tops, '#46295f');
      edged(g, tops, '#8a55aa', line(1.3, .4));
    }
    for (const one of layers) if (isLaid(one)) lay(one);

    dashed(g, plan(builtOf(piece, 'pen')), 'rgba(170,179,194,.55)', 1.2 * thin, 3 * thin, 3 * thin);
    const fields = plan(builtOf(piece, 'field'));
    within(g, fields, () => { hatched(g, box, 3.4 * thin, -1.2); g.strokeStyle = 'rgba(210,150,80,.5)'; g.lineWidth = thin; g.stroke(); });
    edged(g, fields, 'rgba(226,164,92,.85)', 1.3 * thin);
    roads(g, piece, '#a9b2c4', line(1.4, .45));
    roads(g, piece, '#1b202c', -line(1.4, .45));
    for (const b of builtOf(piece, 'bridge', 'dock')) plate(g, b, thin, ['#aeb6c4', '#8f98a8', '#6a7383']);

    filled(g, plan(builtOf(piece, 'fence'), .5 * thin), '#8b94a3');
    for (const b of builtOf(piece, 'house')) plate(g, b, thin, COLD);
    for (const b of builtOf(piece, 'tent')) plate(g, b, thin, ['#f0f3f8', '#a478c4', '#4a2f6a']);
    for (const b of builtOf(piece, 'engine')) plate(g, b, thin, ['#e8a05a', '#8a4a34', '#33201f']);
    const walls = builtOf(piece, 'wall', 'gate', 'brick');
    filled(g, plan(walls, 2.4 * thin), BLACK);
    filled(g, plan(walls, thin), PALE);
    g.fillStyle = '#7d8697';
    for (const b of builtOf(piece, 'wall')) upon(g, b, (long, wide) => {
      const way = Math.max(.3 * wide, wide - Math.max(.45, 4.5 * thin));
      g.fillRect(-long, -way, 2 * long, 2 * way);
      if (way < 5 * thin) return;
      g.beginPath();
      for (let x = 2 - long; x < long; x += 2) { g.moveTo(x, -way); g.lineTo(x, way); }
      g.lineWidth = line(1, .12);
      g.strokeStyle = 'rgba(5,6,10,.35)';
      g.stroke();
    });
    for (const b of builtOf(piece, 'gate')) upon(g, b, (long, wide) => { g.fillStyle = '#1b202c'; g.fillRect(-long * .5, -wide - 2.4 * thin, long, 2 * wide + 4.8 * thin); });
    for (const b of builtOf(piece, 'keep')) plate(g, b, 1.4 * thin, HEATED);
    const towers = builtOf(piece, 'tower');
    filled(g, plan(towers, 1.6 * thin), BLACK);
    filled(g, plan(towers, .4 * thin), '#7d8697');
    for (const { x, z, halfX, halfZ } of towers) {
      const r = Math.max(halfX, halfZ) + 2 * thin;
      star(g, x, z, 4, r * 1.25, r * .72);
      g.fillStyle = '#eef2f7';
      g.fill();
      g.lineWidth = 1.5 * thin;
      g.strokeStyle = BLACK;
      g.stroke();
    }
    dashed(g, plan(builtOf(piece, 'site')), '#ffb347', 1.8 * thin, 3 * thin, 2.5 * thin);
  },

  // A wood is lances set in the ground: no more of them than one can tell apart, none much larger than the next, and on a whole world
  // not much larger than the trees are.
  stands: (piece, { thin, ...scale }) => piece.fewerTrees(Math.min(20 * thin, 12)).map(({ x, z, r }) => (
    { picture: 'lance', x, z, size: stepped(Math.min(18 * thin, Math.max(r, Math.min(11 * thin, 2.5 * r))), { thin, ...scale }) }
  )),
  stand(g, _, size, { thin }) {
    const [tip, side, foot] = [-1.6 * size, .56 * size, .24 * size];
    for (const [to, colour] of [[-side, '#8a95a9'], [side, '#434b5b']] as const) {
      polygon(g, [[0, tip], [to, foot], [0, -.1 * size]]);
      g.fillStyle = colour;
      g.fill();
    }
    polygon(g, [[0, tip], [side, foot], [0, -.1 * size], [-side, foot]]);
    g.lineJoin = 'round';
    g.lineWidth = thin;
    g.strokeStyle = GROUND.grass;
    g.stroke();
  },

  signs: {
    folk(g) { gem(g, 4.6); forged(g, '#cfd6e2'); },
    ally(g) { polygon(g, [[-4.2, -4], [4.2, -4], [4.2, 1], [0, 5.4], [-4.2, 1]]); forged(g, '#6fb1ff'); },
    foe(g) { spike(g, 7.6); forged(g, FOE, FOE); },
    goal(g) { for (const r of [7.4, 4.2]) { ring(g, 0, 0, r, 2.6, BLACK); ring(g, 0, 0, r, 1.3, HOT); } },
    you(g) { polygon(g, [[0, -9.6], [4.8, 6.2], [0, 2.7], [-4.8, 6.2]]); forged(g, '#ffffff', '#ffffff'); },
  },
  pin: (g, mark, hostile) => sign(g, mark, 8.4, hostile ? '#ff8a52' : PALE),
  find(g, mark) {
    emblem(g, mark, 0, 0, 9, BLACK, 7);
    emblem(g, mark, 0, 0, 9, STEEL, 2.2);
  },
  marked(g, strength) {
    g.lineWidth = 1.8;
    g.strokeStyle = `rgba(255,211,122,${strength})`;
    for (let i = 0; i < 4; i++) at(g, 0, 0, () => { g.beginPath(); g.moveTo(4, -9.4); g.lineTo(9.4, -9.4); g.lineTo(9.4, -4); g.stroke(); }, { angle: (i * TURN) / 4 });
  },

  dial(g, hour) {
    g.strokeStyle = STEEL;
    g.lineWidth = 1;
    rays(g, 72, 105, 110);
    g.stroke();
    g.strokeStyle = PALE;
    g.lineWidth = 1.5;
    rays(g, 24, 105, 113, (i) => i % 6 === 0);
    g.stroke();
    if (hour) wayOfLight(g, hour);
    for (let i = 0; i < 4; i++) at(g, 0, 0, () => blade(g, 128), { angle: ((i + .5) * TURN) / 4 });
    if (hour) light(g, hour);
    blade(g, 143);
  },
  letter(g, wind) {
    if (wind === 'N') { letters(g, wind, 0, 0, '400 17px "Germania One"', '#0b0c10', '#dfe5ee', 3); return; }
    disc(g, 0, 0, 11.5, BLACK);
    hoop(g, 0, 0, 10.8, 9.6, STEEL);
    disc(g, 0, 0, 9.6, '#12151c');
    letters(g, wind, 0, .5, '400 15px "Germania One"', '#ffffff');
  },
  bead(g, what) {
    const mark = BEAD_MARKS[what];
    if (!mark) { spike(g, 11); forged(g, FOE, FOE); return; }
    sign(g, mark, 8.6, { foe: FOE, raid: '#ff8a52', goal: HOT, home: PALE }[what]);
  },
};
