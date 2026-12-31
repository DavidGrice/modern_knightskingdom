import { groupBy } from '@/lib/groupBy';
import { cornersOf, type Built, type LandKind, type LandPiece } from '@/lib/land';
import { clamp } from '@/lib/math';
import type { Point } from '@/lib/outlines';
import { along, builtOf, edged, filled, flood, hatched, laid, partWith, plan, roads, stepped, strewn, upon, within } from '../land';
import { BEAD_MARKS, chance, crescent, disc, emblem, letters, linear, polygon, rays, ring, round, shaded, star, TURN } from '../paint';
import type { MapScale, MapStyle, Stand } from '../skin';

type Pen = CanvasRenderingContext2D;
type Line = (wide: number, colour: string) => void;

const NIGHT = '#1a1650', INK = '#120e36', GOLD = '#e9c46a', PALE = '#fff0c0', FAINT = 'rgba(233,196,106,.55)', PLUM = '#54204a', BROWN = '#3a2406';
/** the land as a sky: every kind of it another part of the night */
const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#0b0828', grass: '#231d66', earth: '#3a2562', sand: '#4b3a78', path: '#37307a', floor: '#4a2060', moss: '#1f2869', rock: '#2f2a58',
  ochre: '#543250', snow: '#4d5398', bank: '#23407a', water: '#174a66', lava: '#8a2c3c', hedge: '#0f5552', wall: '#3b3486',
};
/** what is drawn round a kind, where it has a line of its own */
const EDGE: Partial<Record<LandKind, string>> = { water: '#a9dbe6', lava: '#ff9a6a', earth: FAINT, floor: FAINT, hedge: '#9fd8c0', wall: GOLD, none: FAINT };
/** where stars are seen: over open country, and where nobody knows what is there */
const STARRY: readonly LandKind[] = ['none', 'grass', 'sand', 'moss', 'rock', 'ochre', 'snow'];

/** How many times as large as from afar a pattern is drawn from near by, where there is room for it. (The lines stay as fine as they are.) */
const grown = (thin: number): number => clamp(1 / (3 * thin), 1, 2.2);

/* ---------- what stands up ---------- */

/** the hills by the ground they are of: whatever is not named here is no open ground */
const HILLS: Partial<Record<LandKind, string>> = { grass: 'hill', earth: 'hill', moss: 'fell', rock: 'crag', ochre: 'crag', snow: 'peak' };
/** a hill is where the land rises by more than so much for each metre */
const STEEP = .2;
/** how a hill looks: its ground, its outer bow, and those within */
const BOWS: Readonly<Record<string, readonly [ground: string, edge: string, faint: string]>> = {
  hill: ['#2a226e', '233,196,106', '233,196,106'], fell: ['#223272', '233,196,106', '233,196,106'], crag: ['#38306a', '216,200,160', '216,200,160'], peak: ['#565ca6', '255,255,255', '255,255,255'],
};
/** The hills as old charts have them: bows in rows that stand between one another, like the scales of a fish, wherever the land rises
 *  under all of a bow and round it is open ground. The deeper among others one is, the fainter: a range has a bright edge, and its midst is calm. */
function hills(piece: LandPiece, scale: MapScale): Stand[] {
  const { minX, maxX, minZ, maxZ } = piece.box, size = stepped(17 * Math.sqrt(scale.thin), scale), wide = 1.45 * size, high = .95 * size, stands: Stand[] = [];
  const xAt = (row: number, col: number) => (col + (row & 1 ? .5 : 0)) * wide, known = new Map<number, string | undefined>();
  const openAt = (x: number, z: number, far: number) => Array.from({ length: 8 }, (_, i) => (i * TURN) / 8).every((a) => HILLS[piece.kindAt(x + Math.cos(a) * far, z + Math.sin(a) * far)]);
  const hillAt = (row: number, col: number): string | undefined => {
    const key = row * 65536 + col, x = xAt(row, col), z = row * high;
    if (!known.has(key)) known.set(key, HILLS[piece.kindAt(x, z)] && Math.hypot(...piece.slopeAt(x, z, size / 2)) > STEEP && openAt(x, z, size / 2) && openAt(x, z, size) ? HILLS[piece.kindAt(x, z)] : undefined);
    return known.get(key);
  };
  const isAmong = (row: number, col: number, rings: number): boolean => {
    const left = row & 1 ? 0 : -1, round = [[0, -1], [0, 1], [-1, left], [-1, left + 1], [1, left], [1, left + 1]];
    return round.every(([down, on]) => hillAt(row + down, col + on) && (rings < 2 || isAmong(row + down, col + on, rings - 1)));
  };
  if (piece.level) return stands;
  for (let row = Math.ceil(minZ / high); row * high < maxZ; row++) {
    for (let col = Math.ceil(minX / wide - (row & 1 ? .5 : 0)); xAt(row, col) < maxX; col++) {
      const picture = hillAt(row, col);
      if (picture) stands.push({ picture: `${picture} ${isAmong(row, col, 2) ? 2 : isAmong(row, col, 1) ? 1 : 0}`, x: xAt(row, col), z: row * high, size });
    }
  }
  return stands;
}
/** one of them: bows within bows */
function scallop(g: Pen, s: number, [ground, edge, faint]: readonly string[], deep: number, line: Line): void {
  const foot = s * .28, bow = (r: number) => { g.beginPath(); g.arc(0, foot, r, Math.PI, 0); };
  bow(s);
  g.closePath();
  g.fillStyle = ground;
  g.fill();
  bow(s);
  line(1.7, `rgba(${edge},${[1, .66, .4][deep]})`);
  for (const part of [.72, .44]) { bow(s * part); line(.9, `rgba(${faint},${[.55, .36, .24][deep]})`); }
}
/** a tree as a flame that stands still, on a short stem */
function flame(g: Pen, s: number, colour: string, line: Line): void {
  const top = -s * 1.6;
  g.beginPath();
  g.moveTo(0, top);
  g.bezierCurveTo(s * .82, -s * .75, s * .62, 0, 0, 0);
  g.bezierCurveTo(-s * .62, 0, -s * .82, -s * .75, 0, top);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
  line(1.1, '#9fd8c0');
  g.beginPath();
  g.moveTo(0, -s * .95);
  g.lineTo(0, s * .28);
  line(.9, FAINT);
}

/* ---------- what lies on it, and what is built ---------- */

/** water as scales, in rows that stand between one another: `wide` is one of them */
function scales(g: Pen, { minX, maxX, minZ, maxZ }: LandPiece['box'], wide: number): void {
  const high = .42 * wide, r = .36 * wide;
  g.beginPath();
  for (let row = Math.floor(minZ / high) - 1; row * high < maxZ + high; row++) {
    for (let x = (Math.floor(minX / wide) - (row & 1 ? .5 : 1)) * wide; x < maxX + wide; x += wide) { g.moveTo(x - r, row * high); g.arc(x, row * high, r, Math.PI, 0); }
  }
}
/** A wall as a line: which way it goes, how far to the side of the middle of the world it lies, how wide it is, and from where to where. */
interface Run { readonly turn: number; readonly aside: number; readonly half: number; from: number; to: number }
/** Walls are built of pieces, and those that go on in one another are one run. */
function runsOf(walls: readonly Built[]): Run[] {
  const pieces = walls.map(({ x, z, turn, halfX, halfZ }): Run => {
    const way = (halfX < halfZ ? TURN / 4 : 0) - turn, own = way - (TURN / 2) * Math.floor((2 * way) / TURN + .001), cos = Math.cos(own), sin = Math.sin(own);
    const at = x * cos + z * sin, long = Math.max(halfX, halfZ);
    return { turn: own, aside: z * cos - x * sin, half: Math.min(halfX, halfZ), from: at - long, to: at + long };
  });
  // (to a tenth of a metre, and a little beside the round numbers that things are built at)
  return [...groupBy(pieces, ({ turn, aside, half }) => [turn, aside, half].map((n) => Math.round(n * 10 + .1)).join()).values()].flatMap((row) => {
    const runs: Run[] = [];
    for (const piece of row.sort((a, b) => a.from - b.from)) {
      const last = runs[runs.length - 1];
      if (last && piece.from < last.to + .1) last.to = Math.max(last.to, piece.to);
      else runs.push(piece);
    }
    return runs;
  });
}
/** Walls: a band of the night between two rails of gold, with a row of pearls along its middle. Where one ends on another they are one band. */
function walls(g: Pen, all: readonly Built[], thin: number): void {
  const runs = runsOf(all), halfOf = ({ half }: Run) => Math.max(2.2 * thin, half), railOf = (run: Run) => clamp(.36 * halfOf(run), 1.2 * thin, 2.6 * thin);
  const spot = ({ turn, aside }: Run, at: number): Point => [at * Math.cos(turn) - aside * Math.sin(turn), at * Math.sin(turn) + aside * Math.cos(turn)];
  /** how far a run goes on past one of its ends (`way` is -1 or 1): if it ends on another, to the far side of that */
  const pastEnd = (run: Run, at: number, way: number): number => Math.max(0, ...runs.map((other) => {
    const [x, z] = spot(run, at), along = x * Math.cos(other.turn) + z * Math.sin(other.turn), off = z * Math.cos(other.turn) - x * Math.sin(other.turn) - other.aside;
    const across = way * Math.sin(run.turn - other.turn), isOn = Math.abs(off) < other.half + .1 && along > other.from - .1 && along < other.to + .1;
    return isOn && Math.abs(across) > .5 ? (Math.sign(across) * halfOf(other) - off) / across : 0;
  }));
  const ends = runs.map((run) => [pastEnd(run, run.from, -1), pastEnd(run, run.to, 1)]);
  const band = (colour: string, by: (run: Run) => number) => {
    g.strokeStyle = colour;
    runs.forEach((run, i) => {
      const past = by(run);
      along(g, [spot(run, run.from - ends[i][0] - past), spot(run, run.to + ends[i][1] + past)]);
      g.lineWidth = 2 * (halfOf(run) + past);
      g.stroke();
    });
  };
  g.lineCap = 'butt';
  band(GOLD, () => .4 * thin);
  band(NIGHT, (run) => .4 * thin - railOf(run));
  g.strokeStyle = PALE;
  for (const run of runs) {
    const pearl = .58 * halfOf(run), step = 2.3 * pearl;
    g.beginPath();
    for (let n = Math.ceil((run.from + pearl) / step); n * step < run.to - pearl; n++) { g.moveTo(...spot(run, n * step - pearl / 2)); g.lineTo(...spot(run, n * step + pearl / 2)); }
    g.lineWidth = pearl;
    g.stroke();
  }
  g.lineCap = 'round';
}

/** a comet: a star, and its tail behind it to the upper right */
function comet(g: Pen, r: number, colour: string): void {
  g.beginPath();
  g.moveTo(-r * .35, -r * .55);
  g.lineTo(r * 2.5, -r * 1.7);
  g.lineTo(r * .45, r * .55);
  g.closePath();
  g.fillStyle = linear(g, 0, 0, r * 2.4, -r * 1.6, [0, colour], [1, `${colour}00`]);
  g.fill();
  star(g, 0, 0, 5, r, r * .44);
  g.lineJoin = 'round';
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = colour;
  g.fill();
}
/** a small world of its own, with a mark on it */
function globe(g: Pen, mark: Parameters<typeof emblem>[1], ground: string, edge: string, colour: string): void {
  disc(g, 0, 0, 9.4, INK);
  disc(g, 0, 0, 8.5, edge);
  disc(g, 0, 0, 7.2, INK);
  disc(g, 0, 0, 6.5, ground);
  emblem(g, mark, 0, 0, 8.8, colour, 2);
}

/** The Almanac of Hours: the land drawn as the heavens are, in lines of gold on the blue of the night. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { box } = piece, { thin } = scale, large = grown(thin);
    g.lineCap = g.lineJoin = 'round';
    flood(g, box, GROUND[piece.kinds[0]]);
    const edges: [edge: Path2D, colour: string][] = [];
    /** (not before all of the ground is laid: whatever lies beside a kind covers half of its line) */
    const drawEdges = () => { for (const [edge, colour] of edges.splice(0)) edged(g, edge, colour, 1.5 * thin); };
    for (const [kind, shape, edge, over] of laid(piece, scale)) {
      if (over) drawEdges();
      const colour = EDGE[kind];
      if (colour) edges.push([edge, colour]);
      filled(g, shape, GROUND[kind], thin / 2);
      if (kind === 'water' || kind === 'lava') {
        within(g, shape, () => {
          scales(g, box, 10 * thin * large);
          g.lineWidth = .9 * thin;
          g.strokeStyle = kind === 'water' ? 'rgba(200,240,248,.6)' : 'rgba(255,210,150,.7)';
          g.stroke();
        });
      }
      if (kind === 'hedge') { // (a trellis)
        within(g, shape, () => {
          g.lineWidth = .9 * thin;
          g.strokeStyle = 'rgba(159,216,192,.28)';
          for (const angle of [TURN / 8, -TURN / 8]) { hatched(g, box, 9 * thin * large, angle); g.stroke(); }
        });
      }
    }
    drawEdges();
    // stars over all of it, and many more where nobody knows what is there
    strewn(box, 20 * thin, 3.4 * thin, (x, z, n) => {
      const kind = piece.kindAt(x, z), dark = kind === 'none';
      if (!STARRY.includes(kind) || chance(n + 1) > (dark ? .8 : .16)) return;
      if (chance(n + 3) > .88) { star(g, x, z, 4, 3.4 * thin, .7 * thin); g.fillStyle = PALE; g.fill(); return; }
      disc(g, x, z, (.6 + chance(n + 2) * 1.1) * thin, `rgba(255,244,205,${(.25 + chance(n + 4) * .6).toFixed(2)})`);
    });

    const fields = builtOf(piece, 'field'), sown = partWith(box, fields), shape = plan(fields);
    filled(g, shape, 'rgba(233,196,106,.14)');
    if (sown) within(g, shape, () => { hatched(g, sown, 4.4 * thin * large, -Math.PI / 4); g.lineWidth = .8 * thin; g.strokeStyle = FAINT; g.stroke(); });
    edged(g, shape, GOLD, 1.2 * thin);
    // (a piece of land with a fence round it is a figure of the sky: four stars, and lines from one to the next)
    const pens = builtOf(piece, 'pen');
    edged(g, plan(pens), 'rgba(233,196,106,.42)', thin);
    g.fillStyle = GOLD;
    for (const [x, z] of pens.flatMap(cornersOf)) { star(g, x, z, 4, 3 * thin * large, .8 * thin * large); g.fill(); }
    // (a road is a row of stars)
    roads(g, piece, 'rgba(233,196,106,.34)', 2 * thin);
    roads(g, piece, '#140f3f');
    const pearl = 4 * thin * large;
    g.setLineDash([.1, 2.2 * pearl]);
    for (const { line } of piece.ways) { along(g, line); g.lineWidth = pearl; g.strokeStyle = PALE; g.stroke(); }
    g.setLineDash([]);
    for (const b of builtOf(piece, 'bridge', 'dock')) {
      const shape = plan([b]);
      filled(g, shape, PLUM);
      upon(g, b, (long, wide) => { g.beginPath(); for (let at = -long + 2.4 * thin; at < long; at += 3.4 * thin) { g.moveTo(at, -wide); g.lineTo(at, wide); } g.lineWidth = .8 * thin; g.strokeStyle = GOLD; g.stroke(); });
      edged(g, shape, GOLD, 1.4 * thin);
    }
    const sites = plan(builtOf(piece, 'site'));
    filled(g, sites, 'rgba(255,240,192,.18)');
    edged(g, sites, PALE, 1.4 * thin);
    for (const b of builtOf(piece, 'brick')) { const shape = plan([b]); filled(g, shape, '#7a2a5a', .4 * thin); edged(g, shape, GOLD, .7 * thin); }
    for (const b of builtOf(piece, 'fence')) edged(g, plan([b]), GOLD, 1.3 * thin);

    walls(g, builtOf(piece, 'wall'), thin);
    for (const b of builtOf(piece, 'house')) {
      const half = Math.min(b.halfX, b.halfZ), shape = plan([b], .3 * thin);
      filled(g, shape, PLUM);
      if (half > 5 * thin) edged(g, plan([b], -2.4 * thin), FAINT, .8 * thin); // (one as large as that has a frame within its frame)
      edged(g, shape, GOLD, 1.5 * thin);
      disc(g, b.x, b.z, Math.max(1.1 * thin, half * .3), GOLD);
    }
    for (const b of builtOf(piece, 'tent', 'engine', 'gate')) {
      const r = Math.max(b.halfX, b.halfZ, 3.8 * thin);
      if (b.kind === 'tent') polygon(g, [[b.x, b.z - r * 1.15], [b.x + r, b.z + r * .8], [b.x - r, b.z + r * .8]]);
      else { g.beginPath(); g.arc(b.x, b.z, r, 0, TURN); }
      g.fillStyle = b.kind === 'gate' ? PLUM : NIGHT;
      g.fill();
      g.lineWidth = 1.5 * thin;
      g.strokeStyle = b.kind === 'gate' ? PALE : GOLD;
      g.stroke();
      if (b.kind === 'gate' && r > 9 * thin) { // (an arch on it, once there is room for one)
        g.beginPath();
        g.moveTo(b.x - .34 * r, b.z + .5 * r);
        g.arc(b.x, b.z - .12 * r, .34 * r, Math.PI, 0);
        g.lineTo(b.x + .34 * r, b.z + .5 * r);
        g.closePath();
        g.fillStyle = NIGHT;
        g.fill();
        g.strokeStyle = GOLD;
        g.stroke();
      }
      if (b.kind !== 'engine') continue; // (an engine is a planet: a ring and a cross)
      g.beginPath();
      g.moveTo(b.x - r, b.z);
      g.lineTo(b.x + r, b.z);
      g.moveTo(b.x, b.z - r);
      g.lineTo(b.x, b.z + r);
      g.stroke();
    }
    for (const b of builtOf(piece, 'tower')) {
      const r = Math.max(1.42 * Math.max(b.halfX, b.halfZ), 4.4 * thin);
      disc(g, b.x, b.z, r, NIGHT);
      ring(g, b.x, b.z, r, 1.7 * thin, PALE);
      star(g, b.x, b.z, 4, r * .8, r * .28);
      g.fillStyle = GOLD;
      g.fill();
    }
    for (const b of builtOf(piece, 'keep')) {
      const r = Math.max(Math.min(b.halfX, b.halfZ), 7 * thin);
      star(g, b.x, b.z, 8, r * 1.55, r * .9);
      g.fillStyle = GOLD;
      g.fill();
      disc(g, b.x, b.z, r * .78, PALE);
      disc(g, b.x, b.z, r * .58, '#7a2a5a');
    }
  },

  stands(piece, scale) {
    const { thin } = scale, large = grown(thin), every = 16 * thin * large, stands = hills(piece, scale);
    for (const { x, z, r } of piece.fewerTrees(every)) {
      const n = x * 1.7 + z;
      stands.push({ picture: chance(n) > .4 ? 'tree' : 'sapling', x: x + (chance(n + 1) - .5) * .6 * every, z: z + (chance(n + 2) - .5) * .6 * every, size: stepped(clamp(2.2 * r, 7 * thin * large, 10.5 * thin * large) * (.8 + .3 * chance(n + 3)), scale) });
    }
    return stands;
  },
  stand(g, picture, size, { thin }) {
    g.lineCap = g.lineJoin = 'round';
    const [what, deep] = picture.split(' '), line: Line = (wide, colour) => { g.lineWidth = wide * thin; g.strokeStyle = colour; g.stroke(); };
    if (BOWS[what]) scallop(g, size, BOWS[what], Number(deep), line);
    else flame(g, size, what === 'tree' ? '#0f5552' : '#17706a', line);
  },

  signs: {
    folk(g) { disc(g, 0, 0, 4.4, INK); disc(g, 0, 0, 3.3, PALE); },
    ally(g) {
      g.save();
      g.translate(-1, 0);
      shaded(g, '#a5ecff', 3, () => { crescent(g, 5.6); g.fillStyle = '#a5ecff'; g.fill(); });
      crescent(g, 5.6);
      g.lineJoin = 'round';
      g.lineWidth = 2;
      g.strokeStyle = INK;
      g.stroke();
      g.fillStyle = '#a5ecff';
      g.fill();
      g.restore();
    },
    foe: (g) => shaded(g, '#ff4a5a', 4, () => comet(g, 6.4, '#ff5a64')),
    goal: (g) => shaded(g, '#fff0c0', 6, () => { star(g, 0, 0, 4, 11, 3.1); g.fillStyle = '#fffbe6'; g.fill(); }),
    you(g) { // (the needle of a compass)
      const needle = () => polygon(g, [[0, -11.5], [4.4, 0], [0, 8], [-4.4, 0]]);
      shaded(g, '#0a0620', 3, () => { needle(); g.fillStyle = PALE; g.fill(); });
      polygon(g, [[0, -11.5], [4.4, 0], [0, 0]]);
      g.fillStyle = '#e24a5a';
      g.fill();
      polygon(g, [[0, 0], [4.4, 0], [0, 8]]);
      g.fillStyle = '#b98a34';
      g.fill();
      needle();
      g.lineJoin = 'round';
      g.lineWidth = 1.3;
      g.strokeStyle = INK;
      g.stroke();
    },
  },
  pin: (g, mark, hostile) => globe(g, mark, hostile ? '#7a1630' : '#2a2278', hostile ? '#ff8a90' : GOLD, hostile ? '#ffd9d2' : PALE),
  find(g, mark) {
    emblem(g, mark, 0, 0, 9.5, INK, 7);
    emblem(g, mark, 0, 0, 9.5, '#ffe49a', 1.8);
  },
  marked(g, strength) { // (sparks all round it)
    g.globalAlpha *= strength;
    round(8, (angle) => { star(g, Math.cos(angle) * 11, Math.sin(angle) * 11, 4, 3.4, 1); g.lineWidth = 1.4; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#ff7a80'; g.fill(); });
  },

  dial(g, hour) {
    const brass = linear(g, -104, -104, 104, 104, [0, '#fff0c0'], [.5, '#dcb257'], [1, '#a87a2a']);
    if (hour) { // (the shadow a sundial would cast, but of light)
      const angle = (hour.bearing * TURN) / 360;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.sin(angle) * 100, -Math.cos(angle) * 100);
      g.lineWidth = 1;
      g.strokeStyle = hour.night ? 'rgba(190,210,255,.5)' : 'rgba(255,240,192,.6)';
      g.stroke();
    }
    ring(g, 0, 0, 130, 1.2, BROWN);
    ring(g, 0, 0, 110, 1, BROWN);
    g.strokeStyle = BROWN;
    rays(g, 120, 104, 107);
    g.lineWidth = .8;
    g.stroke();
    rays(g, 24, 104, 110);
    g.lineWidth = 1.5;
    g.stroke();
    rays(g, 72, 127, 130);
    g.lineWidth = .8;
    g.stroke();
    round(12, (angle, i) => {
      if (i % 3 === 0) return;
      const at = (off: number, far: number) => [Math.cos(angle + (off * TURN) / 360) * far, Math.sin(angle + (off * TURN) / 360) * far] as const;
      g.beginPath(); // (flames that lick in over the edge of the map)
      g.moveTo(...at(-5, 104));
      g.quadraticCurveTo(...at(.5, 98), ...at(5.5, 90));
      g.quadraticCurveTo(...at(6, 98), ...at(5, 104));
      g.closePath();
      g.fillStyle = brass;
      g.fill();
      g.lineWidth = .9;
      g.strokeStyle = BROWN;
      g.stroke();
      star(g, ...at(0, 118.5), 4, 5, 1.5);
      g.fillStyle = '#2c1a04';
      g.fill();
    }, -Math.PI / 2);
  },
  letter: (g, wind) => letters(g, wind, 0, 1, '700 19px "Cinzel Decorative"', '#2c1a04'),
  light(g, night) {
    g.strokeStyle = BROWN;
    if (night) {
      disc(g, 0, 0, 11.8, BROWN);
      disc(g, 0, 0, 10.9, '#241d62');
      g.save();
      g.translate(-1.2, 0);
      g.rotate(-.4);
      crescent(g, 8);
      g.fillStyle = '#eef2ff';
      g.fill();
      g.restore();
      for (const [x, y] of [[4.6, -3.6], [5.4, 2.6]]) { star(g, x, y, 4, 2.4, .7); g.fillStyle = PALE; g.fill(); }
      return;
    }
    round(12, (angle, i) => {
      const far = i & 1 ? 13 : 17;
      polygon(g, [[Math.cos(angle - .2) * 8, Math.sin(angle - .2) * 8], [Math.cos(angle) * far, Math.sin(angle) * far], [Math.cos(angle + .2) * 8, Math.sin(angle + .2) * 8]]);
      g.fillStyle = '#fff6d2';
      g.fill();
      g.lineWidth = .9;
      g.stroke();
    });
    disc(g, 0, 0, 8, '#fff6d2');
    ring(g, 0, 0, 8, 1.2, BROWN);
    g.beginPath();
    g.moveTo(-3.4, -1.5);
    g.lineTo(-1.4, -1.5);
    g.moveTo(1.4, -1.5);
    g.lineTo(3.4, -1.5);
    g.moveTo(-2.6, 2.8);
    g.quadraticCurveTo(0, 5, 2.6, 2.8);
    g.lineWidth = 1;
    g.lineCap = 'round';
    g.stroke();
  },
  bead(g, what) {
    const mark = BEAD_MARKS[what];
    if (!mark) {
      star(g, 0, 0, 5, 9.4, 4);
      g.lineJoin = 'round';
      g.lineWidth = 2.6;
      g.strokeStyle = '#3a0a14';
      g.stroke();
      g.fillStyle = '#ff4a58';
      g.fill();
      return;
    }
    const [ground, edge, colour] = { foe: ['', '', ''], raid: ['#a81c38', '#ffd9d2', '#ffffff'], goal: ['#fff6d2', GOLD, '#7a2a5a'], home: ['#2a2278', '#a5ecff', '#d8f6ff'] }[what];
    globe(g, mark, ground, edge, colour);
  },
};
