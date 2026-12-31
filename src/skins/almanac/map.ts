import type { LandKind } from '@/lib/land';
import { along, builtOf, edged, filled, flood, hatched, hills, laid, plan, roads, stepped, strewn, upon, within } from '../land';
import { BEAD_MARKS, chance, crescent, disc, emblem, letters, linear, polygon, rays, ring, round, shaded, star, TURN } from '../paint';
import type { MapStyle, Stand } from '../skin';

type Pen = CanvasRenderingContext2D;

const NIGHT = '#1a1650', INK = '#120e36', GOLD = '#e9c46a', PALE = '#fff0c0', FAINT = 'rgba(233,196,106,.55)', BROWN = '#3a2406';
/** the land as a sky: every kind of it another part of the night */
const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#0b0828', grass: '#231d66', earth: '#3a2562', sand: '#4b3a78', path: '#37307a', floor: '#322b7c', moss: '#1d2f6b', rock: '#2f2a58',
  ochre: '#4d2a5e', snow: '#4d5398', bank: '#23407a', water: '#174a66', lava: '#8a2c3c', hedge: '#0f5552', wall: '#3b3486',
};
/** what is drawn round a kind, where it has a line of its own */
const EDGE: Partial<Record<LandKind, string>> = {
  water: '#a9dbe6', lava: '#ff9a6a', floor: FAINT, hedge: '#9fd8c0', wall: GOLD, none: FAINT, rock: FAINT, ochre: FAINT, snow: 'rgba(200,215,255,.5)',
};
const STEEP = .2;

const PICTURES: Readonly<Record<string, (g: Pen, s: number, line: (wide: number, colour: string) => void) => void>> = {
  hill: (g, s, line) => scallops(g, s, '#2a226e', GOLD, FAINT, line),
  crag: (g, s, line) => scallops(g, s, '#38306a', '#d8c8a0', 'rgba(216,200,160,.5)', line),
  peak: (g, s, line) => scallops(g, s, '#565ca6', '#ffffff', 'rgba(255,255,255,.55)', line),
  tree: (g, s, line) => flame(g, s, '#0f5552', line),
  sapling: (g, s, line) => flame(g, s, '#17706a', line),
};
/** a hill as the clouds of old charts are drawn: bows within bows */
function scallops(g: Pen, s: number, ground: string, edge: string, faint: string, line: (wide: number, colour: string) => void): void {
  const foot = s * .28, high = 1.25;
  const bow = (r: number) => { g.beginPath(); g.ellipse(0, foot, r, r * high, 0, Math.PI, 0); };
  bow(s);
  g.closePath();
  g.fillStyle = ground;
  g.fill();
  bow(s);
  line(1.5, edge);
  for (const part of [.68, .38]) { bow(s * part); line(.9, faint); }
}
/** a tree as a flame that stands still */
function flame(g: Pen, s: number, colour: string, line: (wide: number, colour: string) => void): void {
  const foot = s * .2, top = -s * 1.6;
  g.beginPath();
  g.moveTo(0, top);
  g.bezierCurveTo(s * .95, -s * .55, s * .7, foot, 0, foot);
  g.bezierCurveTo(-s * .7, foot, -s * .95, -s * .55, 0, top);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
  line(1, '#9fd8c0');
  g.beginPath();
  g.moveTo(0, -s * .85);
  g.lineTo(0, foot);
  line(.8, FAINT);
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
    const { box } = piece, { thin } = scale;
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
      if (kind === 'water' || kind === 'lava') { // (water as scales, in rows that stand between one another)
        within(g, shape, () => {
          const wide = 5 * thin, high = 4.2 * thin, colour = kind === 'water' ? 'rgba(200,240,248,.62)' : 'rgba(255,210,150,.7)';
          g.beginPath();
          for (let row = Math.floor(box.minZ / high) - 1; row * high < box.maxZ + high; row++) {
            const off = row & 1 ? wide : 0;
            for (let x = Math.floor(box.minX / (2 * wide)) * 2 * wide - 2 * wide + off; x < box.maxX + 2 * wide; x += 2 * wide) { g.moveTo(x - wide * .72, row * high); g.arc(x, row * high, wide * .72, Math.PI, 0); }
          }
          g.lineWidth = .8 * thin;
          g.strokeStyle = colour;
          g.stroke();
        });
      }
    }
    drawEdges();
    // the lines of the chart, and stars over all of it, more where nobody knows what is there
    g.setLineDash([.1, 4 * thin]);
    for (const angle of [0, Math.PI / 2]) { hatched(g, box, 44 * thin, angle, 4.1 * thin); g.lineWidth = 1.1 * thin; g.strokeStyle = 'rgba(233,196,106,.42)'; g.stroke(); }
    g.setLineDash([]);
    strewn(box, 13 * thin, 2 * thin, (x, z, n) => {
      const kind = piece.kindAt(x, z), dark = kind === 'none';
      if (!dark && (chance(n + 1) > .6 || kind === 'water' || kind === 'floor')) return;
      if (dark && chance(n + 3) > .8) { star(g, x, z, 4, 3.4 * thin, .8 * thin); g.fillStyle = PALE; g.fill(); return; }
      disc(g, x, z, (.5 + chance(n + 2) * .9) * thin, `rgba(255,244,205,${(.25 + chance(n + 4) * .6).toFixed(2)})`);
    });

    const fields = plan(builtOf(piece, 'field'));
    filled(g, fields, 'rgba(233,196,106,.16)');
    within(g, fields, () => { hatched(g, box, 4.4 * thin, -Math.PI / 4); g.lineWidth = .8 * thin; g.strokeStyle = FAINT; g.stroke(); });
    edged(g, fields, GOLD, 1.2 * thin);
    edged(g, plan(builtOf(piece, 'pen')), FAINT, 1.1 * thin);
    // (a road is a row of stars)
    roads(g, piece, 'rgba(14,10,48,.72)');
    g.setLineDash([.1, 6.4 * thin]);
    for (const { line } of piece.ways) { along(g, line); g.lineWidth = 2.7 * thin; g.strokeStyle = PALE; g.stroke(); }
    g.setLineDash([]);
    for (const b of builtOf(piece, 'bridge', 'dock')) {
      const shape = plan([b]);
      filled(g, shape, '#54204a');
      upon(g, b, (long, wide) => { g.beginPath(); for (let at = -long + 2.4 * thin; at < long; at += 3.4 * thin) { g.moveTo(at, -wide); g.lineTo(at, wide); } g.lineWidth = .8 * thin; g.strokeStyle = GOLD; g.stroke(); });
      edged(g, shape, GOLD, 1.4 * thin);
    }
    const sites = plan(builtOf(piece, 'site'));
    filled(g, sites, 'rgba(255,240,192,.18)');
    edged(g, sites, PALE, 1.4 * thin);
    for (const b of builtOf(piece, 'brick')) { const shape = plan([b]); filled(g, shape, '#7a2a5a', .4 * thin); edged(g, shape, GOLD, .7 * thin); }
    for (const b of builtOf(piece, 'fence')) edged(g, plan([b]), GOLD, 1.3 * thin);

    g.lineCap = 'butt';
    for (const b of builtOf(piece, 'wall')) { // (a gold line on either side, and a pale one of dashes between)
      const more = Math.max(0, 2.2 * thin - Math.min(b.halfX, b.halfZ));
      const [x, z] = b.halfX < b.halfZ ? [more, 0] : [0, more], shape = plan([{ ...b, halfX: b.halfX + x, halfZ: b.halfZ + z }]);
      edged(g, shape, GOLD, 2.4 * thin);
      filled(g, shape, NIGHT);
      upon(g, b, (long) => { g.beginPath(); g.moveTo(-long, 0); g.lineTo(long, 0); g.setLineDash([1.6 * thin, 2.4 * thin]); g.lineWidth = 1.8 * thin; g.strokeStyle = PALE; g.stroke(); g.setLineDash([]); });
    }
    g.lineCap = 'round';
    for (const b of builtOf(piece, 'house')) {
      const shape = plan([b], .3 * thin);
      filled(g, shape, '#54204a');
      edged(g, shape, GOLD, 1.5 * thin);
      disc(g, b.x, b.z, Math.max(1.1 * thin, Math.min(b.halfX, b.halfZ) * .36), GOLD);
    }
    for (const b of builtOf(piece, 'tent', 'engine', 'gate')) {
      const r = Math.max(b.halfX, b.halfZ, 3.8 * thin);
      if (b.kind === 'tent') polygon(g, [[b.x, b.z - r * 1.15], [b.x + r, b.z + r * .8], [b.x - r, b.z + r * .8]]);
      else { g.beginPath(); g.arc(b.x, b.z, r, 0, TURN); }
      g.fillStyle = b.kind === 'gate' ? '#7a2a5a' : NIGHT;
      g.fill();
      g.lineWidth = 1.5 * thin;
      g.strokeStyle = b.kind === 'gate' ? PALE : GOLD;
      g.stroke();
      if (b.kind !== 'engine') continue; // (an engine is a planet: a ring and a cross)
      g.beginPath();
      g.moveTo(b.x - r, b.z);
      g.lineTo(b.x + r, b.z);
      g.moveTo(b.x, b.z - r);
      g.lineTo(b.x, b.z + r);
      g.stroke();
    }
    for (const b of builtOf(piece, 'tower')) {
      const r = Math.max(b.halfX, b.halfZ, 4.4 * thin);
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
    const { thin } = scale, stands: Stand[] = hills(piece, 24 * thin, STEEP, (steep, by) => stepped(16 * thin * (.56 + .22 * Math.min(1, steep) + .2 * by), scale));
    for (const { x, z, r } of piece.fewerTrees(11 * thin)) stands.push({ picture: chance(x * 1.7 + z) > .4 ? 'tree' : 'sapling', x, z, size: stepped(Math.min(9 * thin, Math.max(r, 4 * thin)), scale) });
    return stands;
  },
  stand(g, picture, size, { thin }) {
    g.lineCap = g.lineJoin = 'round';
    PICTURES[picture](g, size, (wide, colour) => { g.lineWidth = wide * thin; g.strokeStyle = colour; g.stroke(); });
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
