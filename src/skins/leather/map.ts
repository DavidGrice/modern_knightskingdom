import type { Built, LandKind, LandPiece } from '@/lib/land';
import { clamp, clamp01 } from '@/lib/math';
import { builtOf, dashed, edged, filled, flood, hatched, laid, plan, roads, strewn, upon, veil, within } from '../land';
import { BEAD_MARKS, chance, crescent, disc, emblem, letters, linear, polygon, radial, rays, ring, shaded, TURN, type Stop } from '../paint';
import type { MapStyle } from '../skin';

type Pen = CanvasRenderingContext2D;

const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#d6bd8a', grass: '#f3e8c8', earth: '#dfc38a', sand: '#f8eed0', path: '#f3e4bb', floor: '#e4cb95', moss: '#dcd5a0', rock: '#cdbb93',
  ochre: '#e2ba82', snow: '#fcf7e8', bank: '#e6dfb8', water: '#cbd3b4', lava: '#dd7a3c', hedge: '#c3c284', wall: '#b98a4a',
};
const INK = '#4a2810', FAINT = 'rgba(74,40,16,.5)', PAPER = '#f7ebc9', RED = '#a5281a';
/** The surveyor's pen is so broad on the land (metres): but no finer than one still sees, and no broader than so many times that. */
const PEN = .385, BROADEST = 2.4;
/** the sheet has been folded, so many metres apart, and half of that from the middle of the world */
const FOLD = 128;
/** A slope steeper than this has strokes down it (metres for each metre). They stand in rows, each along a line of one height: so far
 *  apart in a row, and from one row to the next where it is as steep as this (pens). */
const STEEP = .16, APART = 5, ROW = 12;
/** and these strokes are no finer than so many times the finest line: far off they would be too many */
const HILLS = 1.7;
/** what of the land is open ground, that can rise: nobody draws a hill where something is built */
const OPEN: readonly LandKind[] = ['grass', 'earth', 'sand', 'moss', 'rock', 'ochre', 'snow'];

/** The parchment is not of one colour: how much browner it is there, 0 to 1. Three layers of soft spots, each a net of its own that
 *  is turned another way: so wide, so much of it, so far turned. */
const SPOTS = [[130, .5, .5], [46, .32, 1.9], [17, .18, 2.7]] as const;
function stain(x: number, z: number): number {
  let much = 0;
  for (const [wide, share, angle] of SPOTS) {
    const u = (x * Math.cos(angle) + z * Math.sin(angle)) / wide, v = (z * Math.cos(angle) - x * Math.sin(angle)) / wide, col = Math.floor(u), row = Math.floor(v);
    const at = (dx: number, dz: number) => chance((col + dx) * 31.17 + (row + dz) * 57.43 + wide), ease = (part: number) => part * part * (3 - 2 * part), p = ease(u - col), q = ease(v - row);
    much += share * ((at(0, 0) * (1 - p) + at(1, 0) * p) * (1 - q) + (at(0, 1) * (1 - p) + at(1, 1) * p) * q);
  }
  return clamp01((much - .22) * 1.8);
}

/** Strokes down the slopes, as a surveyor draws them: each begins where a line of one height crosses one of a net, and ends before the next
 *  row. They are the heavier the steeper it is, and on the side away from the light. */
function slopes(g: Pen, piece: LandPiece, pen: number, longest: number): void {
  const { box } = piece, every = APART * pen, rise = STEEP * ROW * pen, strokes: number[][] = [[], [], [], []];
  const col0 = Math.floor((box.minX - longest) / every) - 1, row0 = Math.floor((box.minZ - longest) / every) - 1;
  const cols = Math.ceil((box.maxX + longest) / every) + 2 - col0, rows = Math.ceil((box.maxZ + longest) / every) + 2 - row0, heights: number[] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) heights.push(piece.heightAt((col0 + col) * every, (row0 + row) * every));
  /** along one side of the net's meshes: from the corner `n` to the one so many on, and `beside` are those to the left and right of it */
  const along = (n: number, next: number, beside: number, x0: number, z0: number) => {
    const from = heights[n], to = heights[n + next], ahead = (to - from) / every, down = next > 1;
    const aside = (heights[n + beside] + heights[n + next + beside] - heights[n - beside] - heights[n + next - beside]) / (4 * every), steep = Math.hypot(ahead, aside);
    if (steep < STEEP || Math.abs(aside) > Math.abs(ahead) || (down && Math.abs(aside) === Math.abs(ahead))) return; // (it crosses the other lines of the net more squarely)
    const apart = 2 ** Math.max(0, Math.round(Math.log2(steep / STEEP))) * rise, east = (down ? aside : ahead) / steep, south = (down ? ahead : aside) / steep;
    for (let height = Math.floor(Math.min(from, to) / apart + 1) * apart; height <= Math.max(from, to); height += apart) { // (the steeper, the fewer rows)
      const gone = (height - from) / ahead, x = down ? x0 : x0 + gone, z = down ? z0 + gone : z0;
      if (!OPEN.includes(piece.kindAt(x, z))) continue;
      const long = Math.min(longest, (apart / steep) * (.6 + .2 * chance(x * 3.1 + z * 7.7))), heavy = .55 * Math.min(1, steep / 1.6) - .4 * Math.min(0, east + south);
      strokes[Math.min(3, Math.floor(heavy * 4))].push(x, z, x - east * long, z - south * long);
    }
  };
  for (let row = 1; row < rows - 2; row++) {
    for (let col = 1; col < cols - 2; col++) {
      const n = row * cols + col, x = (col0 + col) * every, z = (row0 + row) * every;
      along(n, 1, cols, x, z);
      along(n, cols, 1, x, z);
    }
  }
  g.strokeStyle = 'rgba(74,40,16,.55)';
  strokes.forEach((some, i) => {
    g.beginPath();
    for (let n = 0; n < some.length; n += 4) { g.moveTo(some[n], some[n + 1]); g.lineTo(some[n + 2], some[n + 3]); }
    g.lineWidth = (.75 + .4 * i) * pen;
    g.stroke();
  });
}

/** a thing that stands up, and the shadow at its foot */
function raised(g: Pen, shape: Path2D, colour: string, high: number): void {
  g.save();
  g.translate(.9 * high, high);
  filled(g, shape, 'rgba(74,40,16,.35)');
  g.restore();
  filled(g, shape, colour);
}
/** strokes across something that is built, from one of its long sides to the other */
function strokes(g: Pen, b: Built, colour: string, pen: number): void {
  upon(g, b, (long, wide) => {
    g.beginPath();
    for (let at = -long - 2 * wide; at < long; at += 3 * pen) { g.moveTo(at, wide); g.lineTo(at + 2 * wide, -wide); }
    g.lineWidth = .8 * pen;
    g.strokeStyle = colour;
    g.stroke();
  });
}
/** a house from above, hatched */
function house(g: Pen, b: Built, colour: string, pen: number): void {
  const shape = plan([b]);
  raised(g, shape, colour, 1.8 * pen);
  within(g, shape, () => strokes(g, b, INK, pen));
  edged(g, shape, INK, 1.3 * pen);
}
/** A tree from above, for the chart is turned about: the curls of its leaves all the way round, no two alike, and some within, on the side
 *  away from the light. */
function tree(g: Pen, x: number, z: number, r: number, pen: number): void {
  const curl = clamp(.46 * r, 1.6 * pen, 4.4 * pen), many = Math.max(5, Math.round((TURN * (r - .8 * curl)) / (1.55 * curl))), n = chance(x * 1.7 + z) * 99, shape = new Path2D();
  /** where two of its curls meet */
  const meeting = (i: number): readonly [number, number] => {
    const k = i % many, angle = ((i + .5 * chance(n + 3.7 * k)) * TURN) / many + n, far = r * (.66 + .17 * chance(n + 5.3 * k));
    return [x + Math.cos(angle) * far, z + Math.sin(angle) * far];
  };
  shape.moveTo(...meeting(0));
  for (let i = 0; i < many; i++) {
    const [ax, az] = meeting(i), [bx, bz] = meeting(i + 1), u = bx - ax, v = bz - az; // (each swells out past both its ends)
    shape.bezierCurveTo(ax + .65 * v - .16 * u, az - .65 * u - .16 * v, bx + .65 * v + .16 * u, bz - .65 * u + .16 * v, bx, bz);
  }
  shape.closePath();
  raised(g, shape, '#d9cf9c', 1.2 * pen);
  edged(g, shape, INK, 1.1 * pen);
  g.beginPath();
  for (let far = r > 2.4 * curl ? r - 2.2 * curl : 0; far > -.5 * curl; far -= 1.7 * curl) {
    const some = Math.max(1, Math.round((1.5 * far) / curl));
    for (let i = 0; i < some; i++) {
      const angle = .78 + (some > 1 ? (i / (some - 1) - .5) * 2.6 : 0) + .3 * chance(n + far + i), out = Math.max(.1 * r, far), cx = x + Math.cos(angle) * out, cz = z + Math.sin(angle) * out;
      g.moveTo(cx + Math.cos(angle - 1.1) * .7 * curl, cz + Math.sin(angle - 1.1) * .7 * curl);
      g.arc(cx, cz, .7 * curl, angle - 1.1, angle + 1.1);
    }
  }
  g.lineWidth = .9 * pen;
  g.strokeStyle = INK;
  g.stroke();
}
/** the head of a pin that is stuck in the sheet */
function pinhead(g: Pen, r: number, colour: string, lit: string): void {
  g.beginPath();
  g.ellipse(r * .55, r * .7, r, r * .8, 0, 0, TURN);
  g.fillStyle = 'rgba(40,16,0,.45)';
  g.fill();
  disc(g, 0, 0, r, radial(g, -r * .35, -r * .4, 0, r * 1.5, [0, lit], [.5, colour], [1, '#2a0d04']));
}
/** a round piece of the same parchment, sewn on */
function badge(g: Pen, mark: Parameters<typeof emblem>[1], ground: string, colour: string): void {
  shaded(g, 'rgba(40,16,0,.6)', 3, () => disc(g, 0, 0, 8.6, ground), .6, 1.4);
  ring(g, 0, 0, 8.2, 1, colour);
  g.setLineDash([1.7, 1.5]);
  ring(g, 0, 0, 6.9, .7, colour);
  g.setLineDash([]);
  emblem(g, mark, 0, 0, 9.4, colour);
}

/** Saddle & Brass: a surveyor's chart, sepia on parchment, that has been folded to go into a pocket. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { box } = piece, fine = scale.thin, pen = clamp(PEN, fine, BROADEST * fine);
    const inked = (wide: number, colour = INK) => { g.strokeStyle = colour; g.lineWidth = wide * pen; g.stroke(); };
    g.lineCap = g.lineJoin = 'round';
    flood(g, box, GROUND[piece.kinds[0]]);
    for (const [kind, shape, edge] of laid(piece, scale)) {
      filled(g, shape, GROUND[kind], fine / 2);
      if (kind === 'none') within(g, shape, () => { hatched(g, box, 8 * pen, .8); inked(.8, 'rgba(74,40,16,.32)'); });
      if (kind === 'wall') { within(g, shape, () => { hatched(g, box, 3 * pen, -.8); inked(1.1); }); edged(g, edge, INK, 2.4 * pen); }
      if (kind === 'earth') dashed(g, edge, FAINT, 1.1 * pen, 1.1 * pen, 2.6 * pen);
      if (kind === 'water' || kind === 'lava') {
        within(g, shape, () => { // (lines along the shore, the fainter the farther out)
          for (const [far, wide] of [[6.6, .7], [4.4, .8], [2.4, 1]]) {
            edged(g, edge, kind === 'water' ? 'rgba(52,84,92,.75)' : 'rgba(140,40,10,.8)', 2 * (far + wide) * pen);
            edged(g, edge, GROUND[kind], 2 * far * pen);
          }
        });
        edged(g, edge, INK, 1.8 * pen);
      }
      if (kind === 'hedge') within(g, shape, () => { // (leaves)
        g.beginPath();
        strewn(box, 5 * pen, 3 * pen, (x, z, n) => { const from = .3 + chance(n + 7) - .5; g.moveTo(x + 1.6 * pen * Math.cos(from), z + 1.6 * pen * Math.sin(from)); g.arc(x, z, 1.6 * pen, from, from + 2.1); });
        inked(.8, FAINT);
      });
      if (kind === 'hedge' || kind === 'path' || kind === 'floor' || kind === 'rock' || kind === 'ochre') edged(g, edge, kind === 'path' || kind === 'floor' ? FAINT : INK, pen);
      if (kind === 'sand' || kind === 'rock') {
        g.fillStyle = FAINT;
        within(g, shape, () => strewn(box, 5 * pen, 0, (x, z) => g.fillRect(x, z, 1.1 * pen, 1.1 * pen)));
      }
    }
    g.globalCompositeOperation = 'multiply';
    veil(g, box, 5, (x, z) => { const much = stain(x, z); return [255 - 10 * much, 255 - 22 * much, 255 - 42 * much, 1]; });
    g.globalCompositeOperation = 'source-over';
    if (!piece.level) slopes(g, piece, Math.max(pen, HILLS * fine), Math.max(4, 8 * fine));

    dashed(g, plan(builtOf(piece, 'pen')), FAINT, 1.2 * pen, 4 * pen, 3 * pen);
    const fields = plan(builtOf(piece, 'field'));
    within(g, fields, () => { hatched(g, box, 5 * pen, 0, 5 * pen); g.setLineDash([1.5 * pen, 3.5 * pen]); inked(1.2, FAINT); g.setLineDash([]); });
    dashed(g, fields, INK, 1.2 * pen, 4 * pen, 3 * pen);
    roads(g, piece, INK, 1.3 * pen);
    roads(g, piece, PAPER, -1.3 * pen);
    for (const b of builtOf(piece, 'bridge', 'dock')) {
      filled(g, plan([b]), PAPER);
      upon(g, b, (long, wide) => { g.beginPath(); for (const side of [-wide, wide]) { g.moveTo(-long * 1.06, side); g.lineTo(long * 1.06, side); } inked(2.4); });
    }

    for (const { x, z, r } of piece.fewerTrees(18 * pen)) tree(g, x, z, Math.max(3.4 * pen, r * (.62 + .3 * chance(x * 5.3 + z * 2.9))), pen);

    filled(g, plan(builtOf(piece, 'fence'), .4 * pen), INK);
    for (const b of builtOf(piece, 'house')) house(g, b, '#e3c78e', pen);
    for (const b of builtOf(piece, 'tent')) {
      house(g, b, PAPER, pen);
      upon(g, b, (long, wide) => { g.beginPath(); g.moveTo(-long, 0); g.lineTo(long, 0); g.moveTo(0, -wide); g.lineTo(0, wide); inked(1.4); });
    }
    for (const b of builtOf(piece, 'engine')) house(g, b, '#b98a4a', pen);
    filled(g, plan(builtOf(piece, 'gate', 'brick'), .7 * pen), INK);
    const walls = builtOf(piece, 'wall');
    filled(g, plan(walls, -.7), INK, .7 + .7 * pen); // (so their corners are a little round)
    g.lineCap = 'butt';
    for (const b of walls) upon(g, b, (long, wide) => { // (the walk on top, and what throws its shadow over that)
      const step = fine > .25 ? 4 : 2, every = (2 * long) / Math.max(1, Math.round((2 * long) / step));
      g.beginPath();
      g.moveTo(-long, 0);
      g.lineTo(long, 0);
      g.setLineDash([.62 * every, .38 * every]);
      g.lineDashOffset = -.19 * every;
      inked(Math.max(.7, (.7 * wide) / pen), GROUND.grass);
    });
    g.setLineDash([]);
    g.lineDashOffset = 0;
    g.lineCap = 'round';
    for (const b of builtOf(piece, 'gate')) upon(g, b, (long, wide) => { g.fillStyle = PAPER; g.fillRect(-long * .5, -wide - pen, long, 2 * wide + 2 * pen); });
    for (const { x, z, halfX, halfZ } of builtOf(piece, 'tower')) {
      const r = 1.3 * Math.max(halfX, halfZ) + pen;
      disc(g, x, z, r, INK);
      disc(g, x, z, r * .55, GROUND.grass);
    }
    for (const b of builtOf(piece, 'keep')) house(g, b, '#c98f3f', 1.3 * pen);
    dashed(g, plan(builtOf(piece, 'site')), RED, 1.6 * pen, 3 * pen, 2.4 * pen);

    const wide = 9 * fine;
    /** the folds across one side of the piece, from `least` to `most`: seen from far off, only every other one is as deep as it is near by */
    const folds = (least: number, most: number, each: (at: number, ...crease: Stop[]) => void) => {
      for (let n = Math.floor(least / FOLD - .5); (n + .5) * FOLD < most + wide; n++) {
        const deep = n % 2 ? clamp(1.5 - 2 * fine, .3, 1) : 1;
        each((n + .5) * FOLD - wide, [0, 'rgba(90,50,14,0)'], [.48, `rgba(90,50,14,${.28 * deep})`], [.52, `rgba(255,250,225,${.6 * deep})`], [1, 'rgba(255,250,225,0)']);
      }
    };
    folds(box.minX, box.maxX, (x, ...crease) => { g.fillStyle = linear(g, x, 0, x + 2 * wide, 0, ...crease); g.fillRect(x, box.minZ - 1, 2 * wide, box.maxZ - box.minZ + 2); });
    folds(box.minZ, box.maxZ, (z, ...crease) => { g.fillStyle = linear(g, 0, z, 0, z + 2 * wide, ...crease); g.fillRect(box.minX - 1, z, box.maxX - box.minX + 2, 2 * wide); });
  },

  signs: {
    folk: (g) => pinhead(g, 3.8, '#d39a2c', '#fff0b4'),
    ally(g) { // (a pennant on its needle)
      shaded(g, 'rgba(40,16,0,.6)', 2.5, () => { polygon(g, [[-3, -6.4], [6.6, -3], [-3, .4]]); g.fillStyle = '#2c6fa8'; g.fill(); }, 1, 1.6);
      polygon(g, [[-3, -6.4], [6.6, -3], [-3, .4]]);
      g.lineWidth = .9;
      g.lineJoin = 'round';
      g.strokeStyle = '#17324c';
      g.stroke();
      g.beginPath();
      g.moveTo(-3, -7);
      g.lineTo(-3, 6);
      g.lineWidth = 1.5;
      g.strokeStyle = INK;
      g.stroke();
    },
    foe(g) {
      pinhead(g, 5, '#b0241a', '#ffb7a2');
      g.beginPath();
      for (const side of [-1, 1]) { g.moveTo(-2.4, -2.4 * side); g.lineTo(2.4, 2.4 * side); }
      g.lineWidth = 1.5;
      g.lineCap = 'round';
      g.strokeStyle = '#fff1dc';
      g.stroke();
    },
    goal(g) {
      g.beginPath();
      for (const side of [-1, 1]) { g.moveTo(-5.4, -5.2 * side); g.quadraticCurveTo(.4, .6, 5.6, 5.4 * side); }
      g.lineCap = 'round';
      for (const [wide, colour] of [[5.4, 'rgba(247,235,201,.85)'], [2.6, RED]] as const) { g.lineWidth = wide; g.strokeStyle = colour; g.stroke(); }
    },
    you(g) {
      const needle = () => polygon(g, [[0, -10.4], [5.4, 7.4], [0, 3.5], [-5.4, 7.4]]);
      shaded(g, 'rgba(40,16,0,.75)', 4, () => { needle(); g.fillStyle = linear(g, -5.4, 0, 5.4, 0, [0, '#fbe9ae'], [.5, '#d0a03c'], [.52, '#8d601a'], [1, '#c9983a']); g.fill(); }, 0, 1.8);
      g.lineWidth = 1;
      g.lineJoin = 'round';
      g.strokeStyle = '#3a200d';
      g.stroke();
    },
  },
  pin: (g, mark, hostile) => badge(g, mark, hostile ? '#f3d3bd' : PAPER, hostile ? RED : INK),
  find(g, mark) {
    emblem(g, mark, 0, 0, 9.5, GROUND.grass, 7);
    emblem(g, mark, 0, 0, 9.5, INK, 2.2);
  },
  marked(g, strength) { // (gone round twice with a red pencil)
    g.lineWidth = 1.3;
    g.strokeStyle = `rgba(165,40,26,${strength})`;
    for (const [rx, ry, angle] of [[9.4, 8.2, .3], [8.5, 9.3, 1]]) { g.beginPath(); g.ellipse(0, 0, rx, ry, angle, 0, TURN); g.stroke(); }
  },

  dial(g) {
    g.strokeStyle = '#4a2c08';
    g.lineWidth = .9;
    rays(g, 120, 104, 108);
    g.stroke();
    g.lineWidth = 1.4;
    rays(g, 24, 104, 112, (i) => i % 6 === 0);
    g.stroke();
  },
  letter(g, wind) { // (engraved: light catches the lower edge)
    letters(g, wind, 0, 1.2, '400 23px "IM Fell Double Pica SC"', '#fff3c8');
    letters(g, wind, 0, 0, '400 23px "IM Fell Double Pica SC"', '#3a1f06', '#3a1f06', .5);
  },
  light(g, night) {
    g.strokeStyle = '#4a2c08';
    if (night) {
      crescent(g, 9);
      g.fillStyle = '#fffaf0';
      g.fill();
      g.lineWidth = 1.3;
      g.stroke();
      return;
    }
    g.lineWidth = 1.8;
    rays(g, 12, 6.4, 10.4);
    g.stroke();
    disc(g, 0, 0, 5.8, '#fff0b4');
    ring(g, 0, 0, 5.8, 1.3, '#4a2c08');
  },
  bead(g, what) {
    const mark = BEAD_MARKS[what];
    if (!mark) { pinhead(g, 6.6, '#b0241a', '#ffd0c0'); return; }
    badge(g, mark, { foe: PAPER, raid: '#f3c9ae', goal: PAPER, home: '#d6e4ea' }[what], { foe: RED, raid: RED, goal: RED, home: '#1f4a6e' }[what]);
  },
};
