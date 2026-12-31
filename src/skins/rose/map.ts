import type { Box, Built, LandKind } from '@/lib/land';
import type { Point } from '@/lib/outlines';
import { along, builtOf, edged, filled, flood, laid, plan, roads, upon, within } from '../land';
import { BEAD_MARKS, chance, disc, emblem, letters, polygon, radial, ring, round, shaded, tint, TURN } from '../paint';
import type { MapStyle } from '../skin';

type Pen = CanvasRenderingContext2D;

const LEAD = '#08080c', CAME = '#6d7284';
/** the glass each kind of land is laid of: no two panes side by side are quite alike */
const GLASS: Readonly<Record<LandKind, readonly string[]>> = {
  none: ['#15133a', '#1a1846', '#110f2e'], grass: ['#1f9b58', '#27a862', '#178a4b', '#3bb06a'], earth: ['#c98a3c', '#b9772c', '#d69a4e'],
  sand: ['#f0d488', '#f6df9e', '#e8c673'], path: ['#ffe9a8', '#fff3cf', '#f6d98a'], floor: ['#f3cf7a', '#efc25e', '#f8dc98'], moss: ['#7f9a2e', '#93ab3a', '#6d8826'],
  rock: ['#7a7f9c', '#6a6f8e', '#8c90ac'], ochre: ['#d0743a', '#bf632c', '#de8a50'], snow: ['#dfe9f6', '#cfdcf0', '#f0f5fb'], bank: ['#57bd6e', '#6cc97f', '#46ad5f'],
  water: ['#1b49c4', '#2a62e0', '#3f86ff', '#1540a8'], lava: ['#ff5a1f', '#ff8a2a', '#e03a12'], hedge: ['#0a5a35', '#0c6b3e', '#084a2c'], wall: ['#dfe9ef', '#c4d6e2', '#eef4f8'],
};
/** ...and where grass rises to a hill */
const HILL = ['#8a6cc8', '#7a55bd', '#9a7ad4', '#6f4bb0'], FIELD = ['#f2a81d', '#f7bb3f', '#e89a12'], STONE = ['#dfe9ef', '#c4d6e2'];
const STEEP = .22;

/** a pane lit from behind: light in its middle, dark toward the lead */
function lit(g: Pen, x: number, z: number, r: number, colour: string): void {
  g.fillStyle = radial(g, x, z, 0, r, [0, tint(colour, .36)], [.6, colour], [1, tint(colour, -.42)]);
  g.fill();
}
/** The panes of a box, `every` metres wide, or nearly: each corner stands a little off its place, and always at the same one. */
function panes({ minX, maxX, minZ, maxZ }: Box, every: number, each: (corners: readonly Point[], x: number, z: number, n: number) => void): void {
  const corner = (col: number, row: number): Point => {
    const n = col * 31.17 + row * 57.43;
    return [(col + (chance(n) - .5) * .62) * every, (row + (chance(n + .37) - .5) * .62) * every];
  };
  for (let row = Math.floor(minZ / every) - 1; row * every < maxZ + every; row++) {
    for (let col = Math.floor(minX / every) - 1; col * every < maxX + every; col++) {
      each([corner(col, row), corner(col + 1, row), corner(col + 1, row + 1), corner(col, row + 1)], (col + .5) * every, (row + .5) * every, col * 17.31 + row * 41.77);
    }
  }
}
const oneOf = (colours: readonly string[], n: number): string => colours[Math.floor(chance(n) * colours.length)];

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
    const { box } = piece, { thin } = scale, wide = 2.6 * thin, every = 30 * thin;
    g.lineJoin = g.lineCap = 'round';
    flood(g, box, GLASS[piece.kinds[0]][0]);
    for (const [kind, shape, edge] of laid(piece, scale)) {
      const straight = kind === 'floor' || kind === 'wall', green = kind === 'grass' || kind === 'moss' || kind === 'earth' || kind === 'bank';
      within(g, shape, () => {
        const lead = new Path2D();
        panes(box, straight ? every * .62 : kind === 'water' ? every * .7 : every, (corners, x, z, n) => {
          const r = every * .8, at: readonly Point[] = straight ? [[x - every * .31, z - every * .31], [x + every * .31, z - every * .31], [x + every * .31, z + every * .31], [x - every * .31, z + every * .31]] : corners;
          polygon(g, at);
          lit(g, x, z, straight ? every * .5 : r, oneOf(green && !piece.level && Math.hypot(...piece.slopeAt(x, z)) > STEEP ? HILL : GLASS[kind], n));
          at.forEach(([a, b], i) => (i ? lead.lineTo(a, b) : lead.moveTo(a, b)));
          lead.closePath();
        });
        edged(g, lead, LEAD, straight ? wide * .6 : wide * .85);
      });
      edged(g, edge, LEAD, wide);
    }

    for (const b of builtOf(piece, 'field')) {
      const many = 4;
      upon(g, b, (long, half) => {
        for (let i = 0; i < many; i++) {
          g.beginPath();
          g.rect(-long + (i * 2 * long) / many, -half, (2 * long) / many, 2 * half);
          lit(g, -long + ((2 * i + 1) * long) / many, 0, Math.max(half, long / many), FIELD[i % 3]);
          g.lineWidth = wide * .7;
          g.strokeStyle = LEAD;
          g.stroke();
        }
      });
    }
    edged(g, plan(builtOf(piece, 'pen')), 'rgba(255,224,122,.8)', 1.2 * thin);
    // (a road is a ribbon of panes, light and lighter by turns, with lead across where they meet)
    roads(g, piece, LEAD, 2 * wide);
    roads(g, piece, '#fff3cf');
    const long = 17 * thin, lead = .9 * wide;
    g.lineCap = 'butt';
    for (const [colour, dash] of [['#f8dc98', [long, long]], [LEAD, [lead, long - lead]]] as const) {
      g.setLineDash(dash);
      g.strokeStyle = colour;
      for (const { line, half } of piece.ways) { along(g, line); g.lineWidth = 2 * half; g.stroke(); }
    }
    g.setLineDash([]);
    g.lineCap = 'round';

    /** a pane as long and wide as something that is built */
    const one = (b: Built, colour: string, more = 0, line = wide) => {
      const shape = plan([b], more), r = Math.hypot(b.halfX, b.halfZ) + more;
      edged(g, shape, LEAD, 2 * line);
      filled(g, shape, radial(g, b.x, b.z, 0, r, [0, tint(colour, .4)], [.55, colour], [1, tint(colour, -.4)]));
    };
    /** ...and so many side by side */
    const row = (b: Built, colours: readonly string[], long: number) => {
      edged(g, plan([b]), LEAD, 1.8 * wide);
      upon(g, b, (half, high) => {
        const many = Math.max(1, Math.round((2 * half) / long)), part = (2 * half) / many;
        for (let i = 0; i < many; i++) {
          g.beginPath();
          g.rect(-half + i * part, -high, part, 2 * high);
          lit(g, -half + (i + .5) * part, 0, Math.max(part, high) * 1.1, colours[i % colours.length]);
          g.lineWidth = wide * .6;
          g.strokeStyle = LEAD;
          g.stroke();
        }
      });
    };
    for (const b of builtOf(piece, 'bridge', 'dock')) row(b, ['#d9963a', '#c47f28'], 5 * thin);
    for (const b of builtOf(piece, 'brick')) one(b, '#d01f36', 0, wide * .6);
    const sites = plan(builtOf(piece, 'site'));
    filled(g, sites, 'rgba(255,224,122,.35)');
    edged(g, sites, '#ffe07a', 1.4 * thin);

    for (const { x, z, r } of piece.fewerTrees(7 * thin)) {
      const size = Math.min(5.4 * thin, Math.max(r, 3.4 * thin)) * (.8 + chance(x + z) * .3);
      disc(g, x, z, size + wide * .55, LEAD);
      g.beginPath();
      g.arc(x, z, size, 0, TURN);
      lit(g, x, z, size, chance(x * 1.3 + z) > .5 ? '#35d07f' : '#23b56a');
    }
    for (const b of builtOf(piece, 'fence')) row(b, ['#e0a040', '#f0bc62'], 7 * thin);
    for (const b of builtOf(piece, 'house')) {
      one(b, '#d01f36');
      upon(g, b, (long) => { g.beginPath(); g.moveTo(-long, 0); g.lineTo(long, 0); g.lineWidth = .7 * wide; g.strokeStyle = LEAD; g.stroke(); });
    }
    for (const b of builtOf(piece, 'tent', 'engine')) {
      const r = Math.max(b.halfX, b.halfZ, 3.6 * thin);
      polygon(g, [[b.x, b.z - r * 1.2], [b.x + r * 1.2, b.z], [b.x, b.z + r * 1.2], [b.x - r * 1.2, b.z]]);
      g.lineWidth = 2 * wide;
      g.strokeStyle = LEAD;
      g.stroke();
      lit(g, b.x, b.z, r * 1.2, b.kind === 'tent' ? '#ffb52a' : '#a05ae0');
    }
    for (const b of builtOf(piece, 'wall')) row(b, STONE, 12 * thin);
    for (const b of builtOf(piece, 'gate')) one(b, '#ffb52a', .8 * thin);
    for (const b of builtOf(piece, 'tower')) {
      const r = Math.max(b.halfX, b.halfZ, 4 * thin);
      disc(g, b.x, b.z, r + wide, LEAD);
      g.beginPath();
      g.arc(b.x, b.z, r, 0, TURN);
      lit(g, b.x, b.z, r, '#3f86ff');
    }
    for (const b of builtOf(piece, 'keep')) {
      const r = Math.max(Math.min(b.halfX, b.halfZ), 7 * thin);
      one({ ...b, halfX: Math.max(b.halfX, r), halfZ: Math.max(b.halfZ, r) }, '#f2a81d');
      upon(g, b, () => { polygon(g, [[0, -r], [r, 0], [0, r], [-r, 0]]); lit(g, 0, 0, r, '#fff0a8'); g.lineWidth = .8 * wide; g.strokeStyle = LEAD; g.stroke(); });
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
