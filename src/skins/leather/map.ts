import type { Built, LandKind } from '@/lib/land';
import { blot, builtOf, dashed, edged, filled, flood, hatched, laid, plan, roads, strewn, upon, within } from '../land';
import { BEAD_MARKS, chance, crescent, disc, emblem, letters, linear, polygon, radial, rays, ring, round, shaded, TURN } from '../paint';
import type { MapStyle } from '../skin';

type Pen = CanvasRenderingContext2D;

const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#cdb27d', grass: '#efdfb6', earth: '#dfc38a', sand: '#f5e9c6', path: '#f3e4bb', floor: '#e4cb95', moss: '#dcd5a0', rock: '#cdbb93',
  ochre: '#dcae72', snow: '#fbf5e3', bank: '#e6dfb8', water: '#cbd3b4', lava: '#dd7a3c', hedge: '#b7b774', wall: '#4a2810',
};
const INK = '#4a2810', FAINT = 'rgba(74,40,16,.5)', PAPER = '#f7ebc9', RED = '#a5281a';
/** a slope steeper than this has strokes down it (metres for each metre) */
const STEEP = .16;
/** the sheet has been folded, so many times the finest line apart */
const FOLD = 132;

/** a house from above, hatched, and the shadow at its foot */
function house(g: Pen, b: Built, colour: string, thin: number): void {
  const shape = plan([b]);
  g.save();
  g.translate(1.6 * thin, 1.8 * thin);
  filled(g, shape, 'rgba(74,40,16,.35)');
  g.restore();
  filled(g, shape, colour);
  within(g, shape, () => upon(g, b, (long, wide) => {
    g.beginPath();
    for (let at = -long - wide; at < long; at += 3 * thin) { g.moveTo(at, wide); g.lineTo(at + 2 * wide, -wide); }
    g.lineWidth = .8 * thin;
    g.strokeStyle = INK;
    g.stroke();
  }));
  edged(g, shape, INK, 1.3 * thin);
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
    const { box, trees } = piece, { thin } = scale;
    const inked = (wide: number, colour = INK) => { g.strokeStyle = colour; g.lineWidth = wide * thin; g.stroke(); };
    g.lineCap = g.lineJoin = 'round';
    flood(g, box, GROUND[piece.kinds[0]]);
    for (const [kind, shape, edge] of laid(piece, scale)) {
      filled(g, shape, GROUND[kind], thin / 2);
      if (kind === 'none') within(g, shape, () => { for (const angle of [.8, -.8]) { hatched(g, box, 5 * thin, angle); inked(.8, FAINT); } });
      if (kind === 'water' || kind === 'lava') {
        within(g, shape, () => { // (lines along the shore, the fainter the farther out)
          for (const [far, wide] of [[6.6, .7], [4.4, .8], [2.4, 1]]) {
            edged(g, edge, kind === 'water' ? 'rgba(52,84,92,.75)' : 'rgba(140,40,10,.8)', 2 * (far + wide) * thin);
            edged(g, edge, GROUND[kind], 2 * far * thin);
          }
        });
        edged(g, edge, INK, 1.8 * thin);
      }
      if (kind === 'hedge' || kind === 'path' || kind === 'floor' || kind === 'rock' || kind === 'ochre') edged(g, edge, kind === 'path' || kind === 'floor' ? FAINT : INK, thin);
      if (kind === 'sand' || kind === 'rock') {
        g.fillStyle = FAINT;
        within(g, shape, () => strewn(box, 5 * thin, 0, (x, z) => g.fillRect(x, z, 1.1 * thin, 1.1 * thin)));
      }
    }
    strewn(box, 18, 12, (x, z, n) => { // (the parchment itself is not of one colour)
      blot(g, x, z, 5 + chance(n + 2) * 14, n, .3);
      g.fillStyle = chance(n + 3) > .5 ? 'rgba(168,112,44,.07)' : 'rgba(255,248,220,.16)';
      g.fill();
    });
    if (!piece.level) {
      g.strokeStyle = 'rgba(74,40,16,.62)';
      strewn(box, 4.2 * thin, 6 * thin, (x, z, n) => { // (down the slope, the heavier the steeper it is, and on the side away from the light)
        const [east, south] = piece.slopeAt(x, z), steep = Math.hypot(east, south);
        if (steep < STEEP) return;
        const away = Math.max(0, -(east + south) / steep) * .5, long = (3.4 + 2.6 * chance(n + 5)) * thin;
        g.lineWidth = (.45 + Math.min(1, steep) * (.7 + away)) * thin;
        g.beginPath();
        g.moveTo(x, z);
        g.lineTo(x - (east / steep) * long, z - (south / steep) * long);
        g.stroke();
      });
    }

    dashed(g, plan(builtOf(piece, 'pen')), FAINT, 1.2 * thin, 4 * thin, 3 * thin);
    const fields = plan(builtOf(piece, 'field'));
    within(g, fields, () => { hatched(g, box, 5 * thin, 0, 5 * thin); g.setLineDash([1.5 * thin, 3.5 * thin]); inked(1.2, FAINT); g.setLineDash([]); });
    dashed(g, fields, INK, 1.2 * thin, 4 * thin, 3 * thin);
    roads(g, piece, INK, 1.3 * thin);
    roads(g, piece, PAPER, -1.3 * thin);
    for (const b of builtOf(piece, 'bridge', 'dock')) {
      filled(g, plan([b]), PAPER);
      upon(g, b, (long, wide) => { g.beginPath(); for (const side of [-wide, wide]) { g.moveTo(-long * 1.06, side); g.lineTo(long * 1.06, side); } inked(2.4); });
    }

    for (const { x, z, r } of trees) { // (from above, for the chart is turned about: a curled edge all the way round)
      const far = Math.max(r, 2.6 * thin);
      g.beginPath();
      round(6, (angle) => g.arc(x + Math.cos(angle) * far * .62, z + Math.sin(angle) * far * .62, far * .42, angle - 1.25, angle + 1.25), (x + z) % 1);
      g.closePath();
      g.fillStyle = '#d5cb95';
      g.fill();
      inked(1);
    }

    filled(g, plan(builtOf(piece, 'fence'), .4 * thin), INK);
    for (const b of builtOf(piece, 'house')) house(g, b, '#e3c78e', thin);
    for (const b of builtOf(piece, 'tent')) {
      house(g, b, PAPER, thin);
      upon(g, b, (long, wide) => { g.beginPath(); g.moveTo(-long, 0); g.lineTo(long, 0); g.moveTo(0, -wide); g.lineTo(0, wide); inked(1.4); });
    }
    for (const b of builtOf(piece, 'engine')) house(g, b, '#b98a4a', thin);
    filled(g, plan(builtOf(piece, 'wall', 'gate', 'brick'), .7 * thin), INK);
    g.setLineDash([2, 1.2]);
    for (const b of builtOf(piece, 'wall')) upon(g, b, (long, wide) => { g.beginPath(); g.moveTo(-long, 0); g.lineTo(long, 0); g.lineCap = 'butt'; g.lineWidth = Math.max(.7 * thin, wide * .7); g.strokeStyle = GROUND.grass; g.stroke(); });
    g.setLineDash([]);
    for (const b of builtOf(piece, 'gate')) upon(g, b, (long, wide) => { g.fillStyle = PAPER; g.fillRect(-long * .5, -wide - thin, long, 2 * wide + 2 * thin); });
    for (const { x, z, halfX, halfZ } of builtOf(piece, 'tower')) {
      const r = Math.max(halfX, halfZ) + thin;
      disc(g, x, z, r, INK);
      disc(g, x, z, r * .55, GROUND.grass);
    }
    for (const b of builtOf(piece, 'keep')) house(g, b, '#c98f3f', 1.3 * thin);
    dashed(g, plan(builtOf(piece, 'site')), RED, 1.6 * thin, 3 * thin, 2.4 * thin);

    const apart = FOLD * thin, wide = 9 * thin, crease = [[0, 'rgba(90,50,14,0)'], [.48, 'rgba(90,50,14,.28)'], [.52, 'rgba(255,250,225,.6)'], [1, 'rgba(255,250,225,0)']] as const;
    for (let x = Math.floor(box.minX / apart) * apart; x < box.maxX + wide; x += apart) {
      g.fillStyle = linear(g, x - wide, 0, x + wide, 0, ...crease);
      g.fillRect(x - wide, box.minZ - 1, 2 * wide, box.maxZ - box.minZ + 2);
    }
    for (let z = Math.floor(box.minZ / apart) * apart; z < box.maxZ + wide; z += apart) {
      g.fillStyle = linear(g, 0, z - wide, 0, z + wide, ...crease);
      g.fillRect(box.minX - 1, z - wide, box.maxX - box.minX + 2, 2 * wide);
    }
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
