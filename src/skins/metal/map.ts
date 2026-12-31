import type { Built, LandKind } from '@/lib/land';
import { along, builtOf, dashed, edged, filled, flood, hatched, laid, plan, roads, upon, within } from '../land';
import { at, BEAD_MARKS, conic, disc, emblem, hoop, letters, linear, polygon, rays, ring, shaded, star, TURN } from '../paint';
import type { MapStyle, HourOnRing } from '../skin';

type Pen = CanvasRenderingContext2D;

const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#030406', grass: '#12161f', earth: '#1d1a24', sand: '#272632', path: '#232a39', floor: '#212839', moss: '#131c24', rock: '#1b202b',
  ochre: '#261d1d', snow: '#333c4e', bank: '#151d2c', water: '#203b70', lava: '#8a2f16', hedge: '#2c3843', wall: '#e4e9f1',
};
/** what is drawn round a kind: on black steel its colour alone does not tell a rock from the earth before it */
const EDGE: Partial<Record<LandKind, string>> = {
  path: 'rgba(170,179,194,.4)', floor: 'rgba(170,179,194,.4)', rock: 'rgba(170,179,194,.55)', ochre: 'rgba(170,179,194,.55)', hedge: '#8a97a6',
};
const BLACK = '#05060a', STEEL = '#aab3c2', PALE = '#e6eaf1', HOT = '#ffd37a', FOE = '#ff6a2b';
/** a height line stands for so many metres */
const RISE = 6;

/** a plate of steel, or of steel in the fire, lit along the one side */
function plate(g: Pen, b: Built, thin: number, [light, middle, dark]: readonly [string, string, string]): void {
  upon(g, b, (long, wide) => {
    g.fillStyle = linear(g, 0, -wide, 0, wide, [0, light], [.5, middle], [1, dark]);
    g.strokeStyle = BLACK;
    g.lineWidth = 1.2 * thin;
    g.beginPath();
    g.rect(-long, -wide, 2 * long, 2 * wide);
    g.fill();
    g.stroke();
  });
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
    const { box, trees } = piece, { thin } = scale;
    flood(g, box, GROUND[piece.kinds[0]]);
    g.lineCap = g.lineJoin = 'round';
    for (const [kind, shape, edge] of laid(piece, scale)) {
      if (kind === 'wall') filled(g, shape, BLACK, 1.5 * thin);
      filled(g, shape, GROUND[kind], thin / 2);
      const colour = EDGE[kind];
      if (colour) edged(g, edge, colour, thin);
      if (kind !== 'water' && kind !== 'lava') continue;
      within(g, shape, () => {
        hatched(g, box, 5 * thin, 0, 9 * thin);
        g.setLineDash([3 * thin, 6 * thin]);
        g.strokeStyle = kind === 'water' ? 'rgba(140,190,255,.4)' : 'rgba(255,200,110,.7)';
        g.lineWidth = 1.2 * thin;
        g.stroke();
        g.setLineDash([]);
        edged(g, edge, kind === 'water' ? '#4a7fd0' : '#ff9a4a', 3 * thin);
      });
    }
    for (const [every, colour] of [[10, 'rgba(130,145,190,.11)'], [50, 'rgba(130,145,190,.24)']] as const) {
      g.lineWidth = thin;
      g.strokeStyle = colour;
      for (const angle of [0, Math.PI / 2]) { hatched(g, box, every, angle); g.stroke(); }
    }
    g.lineWidth = 1.3 * thin;
    for (const { points, closed, height } of piece.heightLines(RISE)) {
      along(g, points);
      if (closed) g.closePath();
      g.strokeStyle = `rgba(176,110,214,${Math.min(.9, .34 + Math.abs(height) * .009)})`;
      g.stroke();
    }

    dashed(g, plan(builtOf(piece, 'pen')), 'rgba(170,179,194,.55)', 1.2 * thin, 3 * thin, 3 * thin);
    const fields = plan(builtOf(piece, 'field'));
    within(g, fields, () => { hatched(g, box, 3.4 * thin, -1.2); g.strokeStyle = 'rgba(210,150,80,.5)'; g.lineWidth = thin; g.stroke(); });
    edged(g, fields, 'rgba(226,164,92,.85)', 1.3 * thin);
    roads(g, piece, '#a9b2c4', 1.4 * thin);
    roads(g, piece, '#1b202c', -1.4 * thin);
    for (const b of builtOf(piece, 'bridge', 'dock')) plate(g, b, thin, ['#aeb6c4', '#8f98a8', '#6a7383']);

    g.beginPath();
    for (const { x, z, r } of trees) { // (a spike from above: as good from every side)
      for (let i = 0; i < 6; i++) { const angle = (i * TURN) / 6, far = i % 2 ? r * .42 : r * 1.15; g[i ? 'lineTo' : 'moveTo'](x + Math.sin(angle) * far, z - Math.cos(angle) * far); }
      g.closePath();
    }
    g.fillStyle = '#596274';
    g.fill();
    g.lineWidth = .8 * thin;
    g.strokeStyle = GROUND.grass;
    g.stroke();

    filled(g, plan(builtOf(piece, 'fence'), .5 * thin), '#8b94a3');
    for (const b of builtOf(piece, 'house')) plate(g, b, thin, COLD);
    for (const b of builtOf(piece, 'tent')) plate(g, b, thin, ['#f0f3f8', '#a478c4', '#4a2f6a']);
    for (const b of builtOf(piece, 'engine')) plate(g, b, thin, ['#ffb48a', '#8a4a34', '#33201f']);
    const walls = builtOf(piece, 'wall', 'gate', 'brick');
    filled(g, plan(walls, 2.4 * thin), BLACK);
    filled(g, plan(walls, thin), PALE);
    g.fillStyle = '#7d8697';
    for (const b of builtOf(piece, 'wall')) upon(g, b, (long, wide) => g.fillRect(-long, -wide * .3, 2 * long, wide * .6));
    for (const b of builtOf(piece, 'gate')) upon(g, b, (long, wide) => { g.fillStyle = '#1b202c'; g.fillRect(-long * .5, -wide - 2.4 * thin, long, 2 * wide + 4.8 * thin); });
    for (const b of builtOf(piece, 'keep')) plate(g, b, 1.4 * thin, HEATED);
    for (const { x, z, halfX, halfZ } of builtOf(piece, 'tower')) {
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
