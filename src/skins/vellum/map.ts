import type { Built, LandKind } from '@/lib/land';
import { blot, builtOf, edged, filled, flood, hills, laid, partWith, plan, roads, stepped, strewn, upon, within } from '../land';
import { at, BEAD_MARKS, chance, crescent, disc, emblem, lettersRound, linear, polygon, ring, round, shaded, star, TURN } from '../paint';
import type { MapStyle, Stand } from '../skin';

type Pen = CanvasRenderingContext2D;

const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#2b4a86', grass: '#f4e8c6', earth: '#e6c993', sand: '#f8ebbd', path: '#f0d78e', floor: '#ecd9a4', moss: '#d9d8a0', rock: '#ddd2b6',
  ochre: '#e6bd82', snow: '#fdf9ec', bank: '#e3e3ae', water: '#6f9ec9', lava: '#e2702f', hedge: '#8fb269', wall: '#c9a978',
};
const INK = '#2b1709', RED = '#a3211a', BLUE = '#1f4a9c', GOLD = '#e3b437', PAGE = '#fbf1d2', STONE = '#efe3c2';

/** a monk paints a hill where the land rises faster than this (metres for each metre) */
const STEEP = .2;
/** how high things are painted that stand up, as a share of the room a picture has to either side of its foot */
const FOOT = .24;

const wash = (g: Pen, colour: string | CanvasGradient) => { g.fillStyle = colour; g.fill(); };

/** Everything that stands on the land, seen from the side: `s` is how far it may reach to either side. `line` goes round it with the
 *  pen, so many of the finest lines wide. */
const PICTURES: Readonly<Record<string, (g: Pen, s: number, line: (wide: number, colour?: string) => void) => void>> = {
  hill(g, s, line) { hill(g, s, 1.12, '#b9c983', '#93ad62', '#6d8a4a', line); },
  crag(g, s, line) { hill(g, s, 1.5, '#d8c9a4', '#b39a72', '#7f6644', line); },
  peak(g, s, line) { hill(g, s, 1.45, '#ffffff', '#dfe6ea', '#9fb0bc', line); },
  tree(g, s, line) { tree(g, s, '#5f9150', line); },
  sapling(g, s, line) { tree(g, s, '#7da65b', line); },
  wall(g, s, line) { // (its ends are left open: the next piece stands there)
    const high = s * 1.35, tooth = s * .42;
    g.beginPath();
    g.moveTo(-s, FOOT * s);
    for (const [x, y] of [[-s, -high - tooth], [-s / 2, -high - tooth], [-s / 2, -high], [0, -high], [0, -high - tooth], [s / 2, -high - tooth], [s / 2, -high], [s, -high]]) g.lineTo(x, y);
    g.lineTo(s, FOOT * s);
    wash(g, STONE);
    g.beginPath();
    for (const [x, y] of [[-s, -high - tooth], [-s / 2, -high - tooth], [-s / 2, -high], [0, -high], [0, -high - tooth], [s / 2, -high - tooth], [s / 2, -high], [s, -high]]) g.lineTo(x, y);
    g.moveTo(-s, FOOT * s);
    g.lineTo(s, FOOT * s);
    line(1.2);
    g.beginPath();
    g.moveTo(-s * .7, -high * .62);
    g.lineTo(-s * .2, -high * .62);
    g.moveTo(s * .1, -high * .25);
    g.lineTo(s * .7, -high * .25);
    line(.7, 'rgba(43,23,9,.55)');
  },
  gate(g, s, line) {
    const wide = s * .85, high = s * 1.25;
    battlement(g, 0, wide, high, line);
    g.beginPath();
    g.moveTo(-wide * .5, FOOT * s);
    g.lineTo(-wide * .5, -high * .35);
    g.arc(0, -high * .35, wide * .5, Math.PI, 0);
    g.lineTo(wide * .5, FOOT * s);
    g.closePath();
    wash(g, INK);
  },
  tower(g, s, line) { tower(g, 0, s * .42, s * .82, '#27559f', line); },
  turret(g, s, line) { battlement(g, 0, s * .5, s * 1.2, line); },
  keep(g, s, line) {
    tower(g, -s * .56, s * .3, s * .62, '#b3261a', line);
    tower(g, s * .56, s * .3, s * .62, '#b3261a', line);
    tower(g, 0, s * .4, s * .72, '#d9a52e', line, PAGE);
  },
  house(g, s, line) {
    const wide = s * .8, high = s * .55, ridge = s * .55;
    g.beginPath();
    g.rect(-wide, -high, 2 * wide, high + FOOT * s);
    wash(g, '#f3e7c8');
    line(1.2);
    polygon(g, [[-wide * 1.2, -high], [-wide * .7, -high - ridge], [wide * .7, -high - ridge], [wide * 1.2, -high]]);
    wash(g, '#c0452f');
    line(1.2);
    g.fillStyle = INK;
    g.fillRect(-wide * .16, -high * .55, wide * .34, high * .55 + FOOT * s);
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

function hill(g: Pen, s: number, high: number, lit: string, middle: string, dark: string, line: (wide: number, colour?: string) => void): void {
  const up = s * high, low = FOOT * s;
  g.beginPath();
  g.moveTo(-s, low);
  g.bezierCurveTo(-s * .7, -up * .55, -s * .4, -up * 1.02, 0, -up);
  g.bezierCurveTo(s * .45, -up * .95, s * .75, -up * .4, s, low);
  wash(g, linear(g, -s, 0, s, 0, [0, lit], [.5, middle], [1, dark]));
  line(1.4);
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    const at = .2 + i * .13;
    g.moveTo(s * at, -up * (.95 - at * .7));
    g.quadraticCurveTo(s * (at + .07), -up * .35, s * (at + .04), 0);
  }
  line(.7, 'rgba(43,23,9,.6)');
}
function tree(g: Pen, s: number, colour: string, line: (wide: number, colour?: string) => void): void {
  const middle = -s * .85;
  g.beginPath();
  g.moveTo(0, FOOT * s);
  g.lineTo(0, middle);
  line(1.9, '#6b3f16');
  g.beginPath();
  round(7, (angle, i) => {
    const next = angle + TURN / 7, rx = s * .72, ry = s * .74;
    if (!i) g.moveTo(Math.cos(angle) * rx, middle + Math.sin(angle) * ry);
    g.quadraticCurveTo(Math.cos((angle + next) / 2) * rx * 1.42, middle + Math.sin((angle + next) / 2) * ry * 1.42, Math.cos(next) * rx, middle + Math.sin(next) * ry);
  });
  wash(g, colour);
  line(1.1);
}
/** a tower with teeth, `half` as wide */
function battlement(g: Pen, x: number, half: number, high: number, line: (wide: number, colour?: string) => void): void {
  g.beginPath();
  for (let i = 0; i < 3; i++) g.rect(x - half * 1.12 + i * half * .9, -high - half * .42, half * .44, half * .42);
  wash(g, STONE);
  line(1.1);
  g.beginPath();
  g.rect(x - half, -high, 2 * half, high + half * .5);
  wash(g, STONE);
  line(1.3);
  g.fillStyle = 'rgba(120,80,30,.28)';
  g.fillRect(x + half * .3, -high, half * .7, high + half * .5);
}
/** ...and one with a pointed roof */
function tower(g: Pen, x: number, half: number, high: number, roof: string, line: (wide: number, colour?: string) => void, stone = STONE): void {
  g.beginPath();
  g.rect(x - half, -high, 2 * half, high + half * .55);
  wash(g, stone);
  line(1.3);
  g.fillStyle = 'rgba(120,80,30,.28)';
  g.fillRect(x + half * .3, -high, half * .7, high + half * .55);
  g.fillStyle = INK;
  g.fillRect(x - half * .22, -high * .66, half * .44, high * .3);
  polygon(g, [[x - half * 1.25, -high], [x, -high - half * 2], [x + half * 1.25, -high]]);
  wash(g, roof);
  line(1.3);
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

/** The Illuminator's Desk: the world as a monk would paint it, everything from the side and set down where it belongs. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { box } = piece, { thin } = scale;
    const line = (wide: number, colour = INK) => { g.lineWidth = wide * thin; g.strokeStyle = colour; g.stroke(); };
    g.lineCap = g.lineJoin = 'round';
    flood(g, box, GROUND[piece.kinds[0]]);
    for (const [kind, shape, edge] of laid(piece, scale)) {
      filled(g, shape, GROUND[kind], thin / 2);
      if (kind === 'grass' || kind === 'moss') {
        within(g, shape, () => strewn(box, 14, 14, (x, z, n) => {
          blot(g, x, z, 5 + chance(n + 2) * 11, n, .3);
          wash(g, ['rgba(150,170,80,.15)', 'rgba(200,170,90,.14)', 'rgba(110,150,80,.12)'][Math.floor(chance(n + 3) * 3)]);
        }));
      }
      if (kind === 'none') { // (nobody knows what is there: blue, with gold strewn over it)
        within(g, shape, () => strewn(box, 9 * thin, 9 * thin, (x, z) => { star(g, x, z, 4, 1.9 * thin, .6 * thin); wash(g, '#e8c65a'); }));
      }
      if (kind === 'water' || kind === 'lava') {
        within(g, shape, () => strewn(box, 7.5 * thin, 7 * thin, (x, z, n) => {
          const long = 3 * thin;
          g.beginPath();
          g.moveTo(x - long, z);
          g.quadraticCurveTo(x - long / 2, z - long * .7, x, z);
          g.quadraticCurveTo(x + long / 2, z + long * .7, x + long, z);
          line(.9, chance(n + 1) > .5 ? '#fdf8e6' : kind === 'water' ? '#1f4a7c' : '#7a1c08');
        }));
      }
      if (kind === 'water' || kind === 'lava' || kind === 'floor' || kind === 'hedge' || kind === 'none' || kind === 'wall') edged(g, edge, INK, (kind === 'floor' ? 1 : 1.5) * thin);
      if (kind === 'rock' || kind === 'ochre') edged(g, edge, 'rgba(107,63,22,.6)', thin);
    }

    const sown = builtOf(piece, 'field'), fields = plan(sown), part = partWith(box, sown);
    filled(g, fields, '#cfd07a');
    if (part) {
      within(g, fields, () => strewn(part, 3.4 * thin, 3 * thin, (x, z) => {
        const high = 1.6 * thin;
        g.beginPath();
        g.moveTo(x, z + high);
        g.lineTo(x, z - high);
        g.moveTo(x - high * .7, z - high * .8);
        g.lineTo(x, z);
        g.lineTo(x + high * .7, z - high * .8);
        line(.8, '#7a6a1e');
      }));
    }
    edged(g, fields, INK, 1.2 * thin);
    edged(g, plan(builtOf(piece, 'pen')), 'rgba(107,63,22,.75)', 1.1 * thin);
    roads(g, piece, RED, thin);
    roads(g, piece, '#f0d78e', -1.2 * thin);
    for (const b of builtOf(piece, 'bridge', 'dock')) {
      const shape = plan([b]);
      filled(g, shape, '#d9ad6c');
      upon(g, b, (long, wide) => { g.beginPath(); for (let at = -long + 2 * thin; at < long; at += 3 * thin) { g.moveTo(at, -wide); g.lineTo(at, wide); } line(.8); });
      edged(g, shape, INK, 1.5 * thin);
    }
    for (const b of builtOf(piece, 'brick')) { filled(g, plan([b], .5 * thin), INK); filled(g, plan([b], -.3 * thin), '#c0452f'); }
    const sites = plan(builtOf(piece, 'site'));
    filled(g, sites, 'rgba(227,180,55,.35)');
    edged(g, sites, RED, 1.4 * thin);
  },

  stands(piece, scale) {
    const { thin } = scale, stands: Stand[] = hills(piece, 26 * thin, STEEP, (steep, by) => stepped(15 * thin * (.62 + .3 * Math.min(1, steep) + .2 * by), scale));
    const set = (picture: string, x: number, z: number, size: number) => stands.push({ picture, x, z, size });
    for (const { x, z, r } of piece.fewerTrees(11 * thin)) set(chance(x * 1.7 + z) > .4 ? 'tree' : 'sapling', x, z, stepped(Math.min(12 * thin, Math.max(r * 1.15, 4 * thin)), scale));
    /** pieces side by side, all the way along something */
    const along = (picture: string, { x, z, turn, halfX, halfZ }: Built, wide: number) => {
      const long = Math.max(halfX, halfZ), many = Math.max(1, Math.round(long / wide)), half = Math.round((long / many) * 100) / 100, angle = halfX >= halfZ ? turn : turn + Math.PI / 2;
      for (let i = 0; i < many; i++) { const far = (2 * i + 1 - many) * half; set(picture, x + Math.cos(angle) * far, z - Math.sin(angle) * far, half); }
    };
    for (const b of builtOf(piece, 'wall')) along('wall', b, 3.2 * thin);
    for (const b of builtOf(piece, 'fence')) along('pale', b, 2.6 * thin);
    const half = ({ halfX, halfZ }: Built, least: number) => stepped(Math.max(halfX, halfZ, least * thin), scale);
    for (const b of builtOf(piece, 'house')) set('house', b.x, b.z, half(b, 4.4));
    for (const b of builtOf(piece, 'tent')) set('tent', b.x, b.z, half(b, 4));
    for (const b of builtOf(piece, 'engine')) set('engine', b.x, b.z, half(b, 4.6));
    for (const b of builtOf(piece, 'gate')) set('gate', b.x, b.z, half(b, 4.6));
    for (const b of builtOf(piece, 'tower')) set('tower', b.x, b.z, half(b, 4) * 2.2);
    for (const b of builtOf(piece, 'keep')) set('keep', b.x, b.z, half(b, 9) * 1.15);
    return stands;
  },
  stand(g, picture, size, { thin }) {
    g.lineCap = g.lineJoin = 'round';
    PICTURES[picture](g, size, (wide, colour = INK) => { g.lineWidth = wide * thin; g.strokeStyle = colour; g.stroke(); });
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
