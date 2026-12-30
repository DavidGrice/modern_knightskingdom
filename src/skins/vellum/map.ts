import { wider, type Box, type Built, type BuiltKind, type LandKind, type LandPiece } from '@/lib/land';
import { ownToWorld } from '@/lib/math';
import type { Point } from '@/lib/outlines';
import { blot, builtOf, edged, filled, flood, hatched, hills, laid, plan, roads, stepped, strewn, upon, within } from '../land';
import { at, BEAD_MARKS, chance, crescent, disc, emblem, lettersRound, linear, polygon, ring, round, shaded, star, TURN } from '../paint';
import type { MapScale, MapStyle, Stand } from '../skin';

type Pen = CanvasRenderingContext2D;
/** goes round what is on the pen, so many of its lines wide */
type Line = (wide: number, colour?: string) => void;

const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#24478f', grass: '#f4e8c6', earth: '#e6c993', sand: '#f8ebbd', path: '#f0d78e', floor: '#ecd9a4', moss: '#d9d8a0', rock: '#ddd2b6',
  ochre: '#e6bd82', snow: '#fdf9ec', bank: '#e3e3ae', water: '#6f9ec9', lava: '#e2702f', hedge: '#8fb269', wall: '#c9a978',
};
const INK = '#2b1709', RED = '#a3211a', BLUE = '#1f4a9c', GOLD = '#e3b437', PAGE = '#fbf1d2', STONE = '#efe3c2', RAMPART = '#e9dcb6';
/** thin colours that a ground is washed with here and there */
const GREENS = ['rgba(150,170,80,.13)', 'rgba(200,170,90,.13)', 'rgba(110,150,80,.1)'], BROWNS = ['rgba(120,80,30,.08)', 'rgba(150,110,60,.08)', 'rgba(255,248,222,.2)'];
const WASHES: Partial<Record<LandKind, readonly string[]>> = {
  grass: GREENS, moss: GREENS, earth: BROWNS, rock: BROWNS, ochre: BROWNS, snow: ['rgba(120,150,180,.1)', 'rgba(150,140,110,.09)'], hedge: ['rgba(60,100,40,.12)', 'rgba(200,210,120,.14)'],
};

/** a monk paints a hill where the land rises faster than this (metres for each metre) */
const STEEP = .2;
/** how three hills stand together: where each of them is, and how wide to either side, in shares of how far the three of them reach */
const THREE = [[-.42, -.18, .39], [.4, -.1, .41], [0, .32, .5]] as const;
/** how far below its foot whatever stands up is drawn, as a share of the room a picture has to either side of that */
const FOOT = .24;
/** a wall is drawn from so far below its middle (metres) */
const WALL_FOOT = 1.2;

const wash = (g: Pen, colour: string | CanvasGradient) => { g.fillStyle = colour; g.fill(); };
/** How wide a line of the pen is (metres): the finest one from afar, and bolder the nearer one looks, or what is large would be drawn with a hair. */
const nib = (thin: number) => thin * Math.min(2.6, Math.max(1, (.4 / thin) ** .75));
const penOf = (g: Pen, thin: number): Line => {
  const one = nib(thin);
  return (wide, colour = INK) => { g.lineWidth = wide * one; g.strokeStyle = colour; g.stroke(); };
};
/** from one tooth of a wall to the next (metres): twice as far where they would run into each other */
const toothed = (thin: number) => 2 ** Math.ceil(Math.log2(16 * thin));
/** how high a wall is */
const wallHigh = (thin: number) => Math.min(5.2, Math.max(3.4, 22 * thin));

/** Everything that stands on the land, seen from the side: `s` is how far it may reach to either side. */
const PICTURES: Readonly<Record<string, (g: Pen, s: number, line: Line, thin: number) => void>> = {
  hill(g, s, line) { mound(g, s, 1.15, '#b9c983', '#93ad62', '#6d8a4a', line); },
  crag(g, s, line) { mound(g, s, 1.5, '#d8c9a4', '#b39a72', '#7f6644', line); },
  peak(g, s, line) { mound(g, s, 1.5, '#ffffff', '#dfe6ea', '#9fb0bc', line); },
  tree(g, s, line) { tree(g, s, '#5f9150', line); },
  sapling(g, s, line) { tree(g, s, '#7da65b', line); },
  wall(g, _, line, thin) { // one tooth of it, and to either side as far as the next piece begins
    const half = toothed(thin) / 2, end = half + thin, high = wallHigh(thin), top = WALL_FOOT - high * .78, contour = () => {
      for (const [x, y] of [[-end, top], [-half / 2, top], [-half / 2, WALL_FOOT - high], [half / 2, WALL_FOOT - high], [half / 2, top], [end, top]]) g.lineTo(x, y);
    };
    g.beginPath();
    g.moveTo(-end, WALL_FOOT);
    contour();
    g.lineTo(end, WALL_FOOT);
    wash(g, RAMPART);
    g.beginPath();
    contour();
    g.moveTo(-end, WALL_FOOT);
    g.lineTo(end, WALL_FOOT);
    line(1.3);
    g.beginPath();
    for (const [x, up] of [[-half * .8, .24], [half * .1, .48]]) { g.moveTo(x, WALL_FOOT - high * up); g.lineTo(x + half * .6, WALL_FOOT - high * up); }
    line(.7, 'rgba(43,23,9,.55)');
  },
  gate(g, s, line) { // two towers, and the way through between them
    rampart(g, -s * .4, s * .4, FOOT * s, s * .9, 1, line);
    arch(g, s * .22, FOOT * s, s * .5);
    for (const x of [-s * .62, s * .62]) battlement(g, x, s * .3, s * 1.02, line);
  },
  tower(g, s, line) { tower(g, 0, s * .38, FOOT * s, s * .96, '#27559f', line); },
  keep(g, s, line) { // all of a castle: it takes up as much of the page as its own ground, and its name stands over it
    const one = s / 100;
    tower(g, 0, 12 * one, 14 * one, 24 * one, '#d9a52e', line, PAGE);
    g.beginPath();
    g.moveTo(0, -35 * one);
    g.lineTo(0, -45 * one);
    line(1.3);
    polygon(g, [[0, -45 * one], [13 * one, -41 * one], [0, -37 * one]]);
    wash(g, '#b3261a');
    line(1);
    rampart(g, -33 * one, 33 * one, 28 * one, 15 * one, 9, line);
    arch(g, 6 * one, 28 * one, 9 * one);
    for (const x of [-34 * one, 34 * one]) tower(g, x, 9.5 * one, 29 * one, 27 * one, '#b3261a', line);
  },
  house(g, s, line) {
    const wide = s * .78, high = s * .52, ridge = s * .66;
    g.beginPath();
    g.rect(-wide, -high, 2 * wide, high + FOOT * s);
    wash(g, '#f3e7c8');
    line(1.2);
    polygon(g, [[-wide * 1.18, -high], [-wide * .7, -high - ridge], [wide * .7, -high - ridge], [wide * 1.18, -high]]);
    wash(g, '#c0452f');
    line(1.2);
    g.fillStyle = INK;
    g.fillRect(-wide * .18, -high * .5, wide * .4, high * .5 + FOOT * s);
  },
  tent(g, s, line) {
    polygon(g, [[-s * .8, FOOT * s], [0, -s * 1.2], [s * .8, FOOT * s]]);
    wash(g, PAGE);
    line(1.2);
    polygon(g, [[-s * .28, FOOT * s], [0, -s * 1.2], [s * .28, FOOT * s]]);
    wash(g, '#c0452f');
    line(.8);
  },
  engine(g, s, line) {
    g.beginPath();
    g.moveTo(-s * .8, -s * .1);
    g.lineTo(s * .8, -s * .95);
    line(3.4);
    line(1.6, '#b9803c');
    polygon(g, [[-s * .7, -s * .12], [s * .7, -s * .12], [s * .4, -s * .5], [-s * .4, -s * .5]]);
    wash(g, '#b9803c');
    line(1.2);
    for (const x of [-s * .45, s * .45]) { g.beginPath(); g.arc(x, 0, s * .26, 0, TURN); wash(g, '#e6c993'); line(1.2); }
  },
  pale(g, s, line) {
    for (const x of [-s * .6, 0, s * .6]) { polygon(g, [[x - s * .24, FOOT * s], [x - s * .24, -s], [x, -s * 1.45], [x + s * .24, -s], [x + s * .24, FOOT * s]]); wash(g, '#c9995a'); line(.9); }
  },
};

/** a hill, `high` times as high as it is wide to either side, with its shaded side hatched */
function mound(g: Pen, s: number, high: number, lit: string, middle: string, dark: string, line: Line): void {
  const a = s * .94, low = FOOT * s, up = a * high;
  g.beginPath();
  g.moveTo(-a, low);
  g.bezierCurveTo(-a * .7, low - up * .7, -a * .4, low - up * 1.12, 0, low - up);
  g.bezierCurveTo(a * .45, low - up * 1.02, a * .75, low - up * .5, a, low);
  wash(g, linear(g, -a, 0, a, 0, [0, lit], [.5, middle], [1, dark]));
  line(1.7);
  g.beginPath();
  for (let i = 0; i < 7; i++) {
    const at = .18 + i * .1;
    g.moveTo(a * at, low - up * (.9 - at * .75));
    g.quadraticCurveTo(a * (at + .06), low - up * .4, a * (at + .03), low - up * .12);
  }
  line(.8, 'rgba(43,23,9,.6)');
}
function tree(g: Pen, s: number, colour: string, line: Line): void {
  const middle = -s * .92, wide = s * .5, high = s * .56;
  g.beginPath();
  g.moveTo(0, FOOT * s);
  g.lineTo(0, middle);
  line(1.9, '#6b3f16');
  g.beginPath();
  round(7, (angle, i) => {
    const next = angle + TURN / 7, between = angle + TURN / 14;
    if (!i) g.moveTo(Math.cos(angle) * wide, middle + Math.sin(angle) * high);
    g.quadraticCurveTo(Math.cos(between) * wide * 1.46, middle + Math.sin(between) * high * 1.42, Math.cos(next) * wide, middle + Math.sin(next) * high);
  });
  g.closePath();
  wash(g, colour);
  line(1.2);
}
/** a wall from one side to the other, with so many teeth */
function rampart(g: Pen, from: number, to: number, foot: number, high: number, teeth: number, line: Line): void {
  const wide = (to - from) / (2 * teeth + 1);
  g.beginPath();
  g.moveTo(from, foot);
  for (let i = 0; i <= 2 * teeth; i++) for (const x of [i, i + 1]) g.lineTo(from + x * wide, foot - high * (i % 2 ? 1 : .76));
  g.lineTo(to, foot);
  g.closePath();
  wash(g, RAMPART);
  line(1.3);
}
/** the way in through one, as dark as it is */
function arch(g: Pen, half: number, foot: number, high: number): void {
  g.beginPath();
  g.moveTo(-half, foot);
  g.arc(0, foot - high + half, half, Math.PI, 0);
  g.lineTo(half, foot);
  wash(g, INK);
}
/** a tower with teeth, `half` as wide */
function battlement(g: Pen, x: number, half: number, high: number, line: Line): void {
  g.beginPath();
  for (let i = 0; i < 3; i++) g.rect(x - half * 1.15 + i * half * .92, -high - half * .46, half * .46, half * .46);
  wash(g, STONE);
  line(1.2);
  g.beginPath();
  g.rect(x - half, -high, 2 * half, high + half * .8);
  wash(g, STONE);
  line(1.4);
  shade(g, x, half, -high, high + half * .8);
  g.fillStyle = INK;
  g.fillRect(x - half * .22, -high * .66, half * .44, high * .28);
}
/** ...and one with a pointed roof, its walls from `foot` so far up */
function tower(g: Pen, x: number, half: number, foot: number, high: number, roof: string, line: Line, stone = STONE): void {
  g.beginPath();
  g.rect(x - half, foot - high, 2 * half, high);
  wash(g, stone);
  line(1.4);
  shade(g, x, half, foot - high, high);
  g.fillStyle = INK;
  g.fillRect(x - half * .22, foot - high * .62, half * .44, high * .28);
  polygon(g, [[x - half * 1.25, foot - high], [x, foot - high - half * 2.1], [x + half * 1.25, foot - high]]);
  wash(g, roof);
  line(1.4);
}
/** the side of a tower that the light does not fall on */
function shade(g: Pen, x: number, half: number, top: number, high: number): void {
  g.fillStyle = 'rgba(120,80,30,.28)';
  g.fillRect(x + half * .3, top, half * .7, high);
}

/** a shield in the arms of whoever it is: with a flat top, or pointed all round */
function shield(g: Pen, half: number, colour: string, kite = false): void {
  g.beginPath();
  if (kite) {
    g.moveTo(-half * .8, -half * .7);
    g.quadraticCurveTo(0, -half * 1.9, half * .8, -half * .7);
    g.quadraticCurveTo(half * .8, half * .5, 0, half * 1.7);
    g.quadraticCurveTo(-half * .8, half * .5, -half * .8, -half * .7);
  } else {
    g.moveTo(-half * .9, -half);
    g.lineTo(half * .9, -half);
    g.lineTo(half * .9, 0);
    g.quadraticCurveTo(half * .8, half * .8, 0, half * 1.25);
    g.quadraticCurveTo(-half * .8, half * .8, -half * .9, 0);
  }
  g.closePath();
  g.lineJoin = 'round';
  painted(g, colour);
}
/** ink round it, and a light edge round that */
function painted(g: Pen, colour: string, ink = 1): void {
  for (const [wide, line] of [[ink + 2.8, 'rgba(251,241,210,.95)'], [ink * 2, INK]] as const) { g.lineWidth = wide; g.strokeStyle = line; g.stroke(); }
  wash(g, colour);
}
function roundel(g: Pen, mark: Parameters<typeof emblem>[1], ground: string, colour: string): void {
  disc(g, 0, 0, 9.4, INK);
  disc(g, 0, 0, 8.6, GOLD);
  disc(g, 0, 0, 7.4, INK);
  disc(g, 0, 0, 6.8, ground);
  emblem(g, mark, 0, 0, 8.8, colour);
}

/** the sun with a face and its rays about it, or the moon in a round of the night, both in leaf gold */
function inTheSky(g: Pen, night: boolean): void {
  const gold = linear(g, -12, -12, 12, 12, [0, '#fff2b8'], [.5, GOLD], [1, '#b17e17']);
  g.strokeStyle = INK;
  if (night) {
    disc(g, 0, 0, 12.2, INK);
    disc(g, 0, 0, 11.3, gold);
    disc(g, 0, 0, 9.4, '#23407c');
    g.rotate(-.5);
    crescent(g, 7);
    wash(g, '#fbf6e6');
    g.rotate(.5);
    for (const [x, y] of [[4.4, -2.6], [3, 3.4]]) { star(g, x, y, 4, 2, .7); wash(g, '#fbf6e6'); }
    return;
  }
  star(g, 0, 0, 12, 17, 8.6);
  wash(g, gold);
  g.lineWidth = .9;
  g.stroke();
  disc(g, 0, 0, 8.5, gold);
  ring(g, 0, 0, 8.5, 1.2, INK);
  g.beginPath();
  g.moveTo(-3.8, -2);
  g.lineTo(-1.6, -2);
  g.moveTo(1.6, -2);
  g.lineTo(3.8, -2);
  g.moveTo(0, -1.6);
  g.lineTo(0, 1);
  g.moveTo(-3, 3.2);
  g.quadraticCurveTo(0, 5.4, 3, 3.2);
  g.lineWidth = 1.1;
  g.lineCap = 'round';
  g.stroke();
}

/* ---------- the land ---------- */

/** thin colour laid on a ground in a few large spots */
function washed(g: Pen, box: Box, colours: readonly string[], thin: number): void {
  const far = 2 ** Math.max(0, Math.round(Math.log2(thin / .25))); // (from afar they are as much larger, and as much farther apart)
  strewn(box, 36 * far, 34 * far, (x, z, n) => { blot(g, x, z, (6 + 17 * chance(n + 2)) * far, n, .45); wash(g, colours[Math.floor(chance(n + 3) * colours.length)]); });
}
/** Gold on blue in lozenges, as it stands behind the figures of a miniature: there is nothing here that anybody knows of. */
function diaper(g: Pen, box: Box, one: number, line: Line): void {
  const half = 9 * one; // (from the middle of a lozenge to its corners)
  for (const angle of [Math.PI / 4, -Math.PI / 4]) { hatched(g, box, half * Math.SQRT2, angle); line(.7, '#3f66b0'); }
  for (let row = Math.floor(box.minZ / half); row * half < box.maxZ + half; row++) {
    for (let col = Math.floor(box.minX / half); col * half < box.maxX + half; col++) {
      if ((row + col) % 2) { star(g, col * half, row * half, 4, 2 * one, .7 * one); wash(g, '#e8c65a'); }
    }
  }
}
function waves(g: Pen, box: Box, one: number, line: Line, dark: string): void {
  const long = 4.5 * one;
  strewn(box, 13 * one, long, (x, z, n) => {
    g.beginPath();
    g.moveTo(x - long, z);
    g.quadraticCurveTo(x - long / 2, z - long * .7, x, z);
    g.quadraticCurveTo(x + long / 2, z + long * .7, x + long, z);
    line(.9, chance(n + 1) > .5 ? '#fdf8e6' : dark);
  });
}
/** sprigs of three leaves, all over a hedge */
function sprigs(g: Pen, box: Box, one: number, line: Line): void {
  const long = 2.4 * one;
  strewn(box, 9 * one, long, (x, z) => {
    g.beginPath();
    for (const [aside, up] of [[-1, .5], [0, 1.1], [1, .5]]) { g.moveTo(x, z + long); g.quadraticCurveTo(x + aside * long * .3, z, x + aside * long, z - up * long); }
    line(.9, '#5b8541');
  });
}
/** the joints between its stones, all over a wall that is seen from above */
function joints(g: Pen, box: Box, one: number, line: Line): void {
  const course = 5 * one, long = 2.6 * one;
  strewn(box, 11 * one, long, (x, z) => { const y = Math.round(z / course) * course; g.beginPath(); g.moveTo(x - long, y); g.lineTo(x + long, y); line(.7, 'rgba(43,23,9,.4)'); });
}
/** ears of corn in rows, one at the least */
function corn(g: Pen, { x, z, turn, halfX, halfZ }: Built, one: number, line: Line): void {
  const step = 8 * one, high = 2.7 * one, places = (half: number) => { const many = Math.max(1, Math.floor((2 * half) / step)); return Array.from({ length: many }, (_, i) => (i - (many - 1) / 2) * step); };
  for (const u of places(halfX)) {
    for (const v of places(halfZ)) {
      const { x: left, z: top } = ownToWorld({ x, z, turn }, u, v);
      g.beginPath();
      g.moveTo(left, top + high);
      g.lineTo(left, top - high);
      g.moveTo(left - high * .7, top - high * .8);
      g.lineTo(left, top);
      g.lineTo(left + high * .7, top - high * .8);
      line(.9, '#7a6a1e');
    }
  }
}

/* ---------- where what stands up on it has its foot ---------- */

/** Hills, three by three. (One of them may stand on another square than the middle of the three.) */
function ranges(piece: LandPiece, scale: MapScale): Stand[] {
  const far = Math.max(20, 50 * scale.thin), { minX, maxX, minZ, maxZ } = piece.box;
  return hills({ ...piece, box: wider(piece.box, far) }, 2.2 * far, STEEP, (_, by) => far * (.8 + .4 * by))
    .flatMap(({ picture, x, z, size }) => THREE.map(([east, south, half]) => ({ picture, x: x + east * size, z: z + south * size, size: stepped(half * size, scale) })))
    .filter(({ x, z }) => x >= minX && x < maxX && z >= minZ && z < maxZ);
}
/** Where the pieces of a wall stand, so many metres from one to the next: at the same places for all that is on one line, or one wall
 *  would have its teeth in the gaps of another that lies over it. */
function piecesOf({ x, z, turn, halfX, halfZ }: Built, every: number): Point[] {
  const angle = halfX >= halfZ ? turn : turn + Math.PI / 2, east = Math.cos(angle), south = -Math.sin(angle);
  const long = Math.max(halfX, halfZ), middle = x * east + z * south, pieces: Point[] = [];
  for (let at = Math.ceil((middle - long) / every) * every; at < middle + long; at += every) pieces.push([x + (at - middle) * east, z + (at - middle) * south]);
  return pieces.length ? pieces : [[x, z]];
}

/** The Illuminator's Desk: the world as a monk would paint it, everything from the side and set down where it belongs. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { box } = piece, { thin } = scale, one = nib(thin), line = penOf(g, thin);
    g.lineCap = g.lineJoin = 'round';
    flood(g, box, GROUND[piece.kinds[0]]);
    for (const [kind, shape, edge] of laid(piece, scale)) {
      filled(g, shape, GROUND[kind], thin / 2);
      within(g, shape, () => {
        if (WASHES[kind]) washed(g, box, WASHES[kind], thin);
        if (kind === 'none') diaper(g, box, one, line);
        if (kind === 'water') waves(g, box, one, line, '#1f4a7c');
        if (kind === 'lava') waves(g, box, one, line, '#7a1c08');
        if (kind === 'hedge') sprigs(g, box, one, line);
        if (kind === 'wall') joints(g, box, one, line);
      });
      if (kind === 'water' || kind === 'lava' || kind === 'floor' || kind === 'hedge' || kind === 'none' || kind === 'wall') edged(g, edge, INK, (kind === 'floor' ? 1 : 1.4) * one);
      if (kind === 'rock' || kind === 'ochre') edged(g, edge, 'rgba(107,63,22,.6)', one);
    }

    const sown = builtOf(piece, 'field'), fields = plan(sown);
    filled(g, fields, '#cfd07a');
    within(g, fields, () => sown.forEach((b) => corn(g, b, one, line)));
    edged(g, fields, INK, 1.2 * one);
    edged(g, plan(builtOf(piece, 'pen')), 'rgba(107,63,22,.75)', 1.1 * one);
    roads(g, piece, RED, one);
    roads(g, piece, '#f0d78e', -1.2 * one);
    for (const b of builtOf(piece, 'bridge', 'dock')) {
      const shape = plan([b]);
      filled(g, shape, '#d9ad6c');
      upon(g, b, (long, wide) => { g.beginPath(); for (let at = -long + 2 * one; at < long; at += 3 * one) { g.moveTo(at, -wide); g.lineTo(at, wide); } line(.8); });
      edged(g, shape, INK, 1.4 * one);
    }
    for (const b of builtOf(piece, 'brick')) { filled(g, plan([b], .5 * thin), INK); filled(g, plan([b], -.3 * thin), '#c0452f'); }
    const walls = builtOf(piece, 'wall'); // (seen from above: one that runs across the page stands up on it besides)
    filled(g, plan(walls, .65 * one), INK);
    filled(g, plan(walls, -.65 * one), RAMPART);
    const sites = plan(builtOf(piece, 'site'));
    filled(g, sites, 'rgba(227,180,55,.35)');
    edged(g, sites, RED, 1.4 * one);
  },

  stands(piece, scale) {
    const { thin } = scale, stands = ranges(piece, scale), every = toothed(thin), walled = new Set<string>();
    const set = (picture: string, x: number, z: number, size: number) => stands.push({ picture, x, z, size });
    for (const { x, z, r } of piece.fewerTrees(Math.max(28 * thin, 5))) {
      const by = chance(x * 1.7 + z), aside = (n: number) => (chance(x + z * 1.3 + n) - .5) * 9 * thin; // (the smaller ones are the lighter ones, and no row of them is quite straight)
      set(by > .4 ? 'tree' : 'sapling', x + aside(1), z + aside(2), stepped(Math.min(40 * thin, Math.max(16 * thin, r * 1.5)) * (.8 + .4 * by), scale));
    }
    for (const b of builtOf(piece, 'wall')) {
      for (const [x, z] of piecesOf(b, every)) {
        const place = `${Math.round(x * 9)},${Math.round(z * 9)}`;
        if (Math.abs(Math.cos(b.halfX >= b.halfZ ? b.turn : b.turn + Math.PI / 2)) < .5 || walled.has(place)) continue;
        walled.add(place);
        set('wall', x, z, Math.max(4, every / 2));
      }
    }
    for (const b of builtOf(piece, 'fence')) for (const [x, z] of piecesOf(b, 5.2 * thin)) set('pale', x, z, 2.6 * thin);
    /** so many times as large as it is, for whoever looks for it, and never too small to be made out; its foot `south` of its middle */
    const show = (kind: BuiltKind, times: number, least: number, south = 0) => {
      for (const { x, z, halfX, halfZ } of builtOf(piece, kind)) set(kind, x, z + south, stepped(Math.max(Math.max(halfX, halfZ) * times, least * thin), scale));
    };
    show('house', 2, 16);
    show('tent', 1.6, 16);
    show('engine', 1.6, 16);
    show('keep', 4.7, 40);
    show('tower', 4, 9, 1); // (it stands in front of the walls that meet there, and so does a gate)
    show('gate', 1.6, 14, 1.5);
    return stands;
  },
  stand(g, picture, size, { thin }) {
    g.lineCap = g.lineJoin = 'round';
    PICTURES[picture](g, size, penOf(g, thin), thin);
  },

  signs: {
    folk(g) { polygon(g, [[0, -4.8], [3.8, 0], [0, 4.8], [-3.8, 0]]); g.lineJoin = 'round'; painted(g, GOLD, .8); },
    ally: (g) => shield(g, 4.3, '#2f62b8'),
    foe: (g) => shield(g, 4.3, '#c22a1c', true),
    goal(g) { star(g, 0, 0, 8, 7.6, 3.9); g.lineJoin = 'round'; painted(g, '#f0c63e'); },
    you(g) {
      g.beginPath();
      g.moveTo(0, -10);
      g.quadraticCurveTo(2, 0, 6, 6.8);
      g.quadraticCurveTo(0, 3, -6, 6.8);
      g.quadraticCurveTo(-2, 0, 0, -10);
      g.closePath();
      g.lineJoin = 'round';
      painted(g, RED);
    },
  },
  pin: (g, mark, hostile) => roundel(g, mark, hostile ? '#c22a1c' : PAGE, hostile ? '#fdf0cf' : INK),
  find(g, mark) {
    emblem(g, mark, 0, 0, 9.5, PAGE, 7);
    emblem(g, mark, 0, 0, 9.5, INK, 2.2);
  },
  marked(g, strength) { // (a small hand has drawn flames round it)
    g.globalAlpha *= strength;
    star(g, 0, 0, 10, 11, 7.6);
    g.lineJoin = 'round';
    for (const [wide, colour] of [[2.4, PAGE], [1.2, '#c22a1c']] as const) { g.lineWidth = wide; g.strokeStyle = colour; g.stroke(); }
  },

  dial(g, hour) {
    round(4, (angle) => {
      const x = Math.cos(angle) * 117, y = Math.sin(angle) * 117;
      star(g, x, y, 4, 5, 1.7);
      wash(g, GOLD);
      g.lineWidth = .8;
      g.strokeStyle = INK;
      g.stroke();
    }, TURN / 8);
    // (the winds by their names, and what stands in the sky passes behind them)
    if (hour) at(g, Math.sin((hour.bearing * TURN) / 360) * 117, -Math.cos((hour.bearing * TURN) / 360) * 117, () => inTheSky(g, hour.night));
    for (const [words, i] of [['Septentrio', 0], ['Oriens', 1], ['Meridies', 2], ['Occidens', 3]] as const) {
      lettersRound(g, words, 111, (i * TURN) / 4, '700 17px UnifrakturCook', i ? BLUE : RED, PAGE, 3);
    }
  },
  bead(g, what) {
    const mark = BEAD_MARKS[what];
    if (!mark) { shaded(g, 'rgba(30,14,0,.5)', 3, () => shield(g, 6, '#c22a1c', true)); return; }
    roundel(g, mark, { foe: RED, raid: '#c22a1c', goal: '#f6d873', home: '#2f62b8' }[what], what === 'goal' ? INK : '#fdf0cf');
  },
};
