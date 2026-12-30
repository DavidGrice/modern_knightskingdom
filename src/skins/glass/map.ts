import type { Built, LandKind } from '@/lib/land';
import { clamp01 } from '@/lib/math';
import { blot, builtOf, dashed, edged, filled, flood, laid, lightOn, plan, roads, strewn, upon, veil, within } from '../land';
import { BEAD_MARKS, chance, disc, emblem, letters, linear, radial, rays, ring, shaded, TURN } from '../paint';
import type { MapStyle } from '../skin';

type Pen = CanvasRenderingContext2D;

const GROUND: Readonly<Record<LandKind, string>> = {
  none: '#17597a', grass: '#7bcf3c', earth: '#d3a866', sand: '#f6e29c', path: '#fff3cf', floor: '#f3ecd0', moss: '#8cbf52', rock: '#b3c0bf',
  ochre: '#e4b36a', snow: '#f4fbff', bank: '#d8efaa', water: '#1f9fe0', lava: '#ff6a24', hedge: '#3f9a35', wall: '#eaf3f6',
};
/** the dark rim of what rises straight from the ground */
const RIM: Partial<Record<LandKind, string>> = { hedge: '#146b2c', wall: '#8fa6b2', rock: '#7f9196', ochre: '#b0742f' };
const DEEP = '#0a5a86', ROAD = '#fff3cf', SHADE = 'rgba(0,50,40,.34)';

/** a roof of two sides, light on the one and dark on the other, and its ridge */
function roof(g: Pen, b: Built, lit: string, dark: string, thin: number): void {
  upon(g, b, (long, wide) => {
    g.fillStyle = dark;
    g.fillRect(-long, -wide, 2 * long, 2 * wide);
    g.fillStyle = lit;
    g.fillRect(-long, -wide, 2 * long, wide);
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.fillRect(-long, -thin / 2, 2 * long, thin);
  });
}
/** a drop of glass: a rim of white, its colour, and the light caught in its upper half */
function drop(g: Pen, path: (r: number) => void, r: number, colour: string, dark: string): void {
  shaded(g, colour, 4.5, () => { path(r); g.fillStyle = dark; g.fill(); });
  g.lineWidth = .9;
  g.strokeStyle = '#ffffff';
  g.stroke();
  path(r * .74);
  g.fillStyle = colour;
  g.fill();
  g.beginPath();
  g.ellipse(0, -r * .4, r * .46, r * .26, 0, 0, TURN);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.fill();
}
const circle = (g: Pen) => (r: number) => { g.beginPath(); g.arc(0, 0, r, 0, TURN); };
const square = (g: Pen) => (r: number) => { g.beginPath(); g.roundRect(-r * .92, -r * .92, r * 1.84, r * 1.84, r * .4); };
const lozenge = (g: Pen) => (r: number) => { g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r * 1.3, 0); g.lineTo(0, r * 1.3); g.lineTo(-r * 1.3, 0); g.closePath(); };

/** Aero Glass Realm: the land from the air on a bright day, and drops of glass on it. */
export const map: MapStyle = {
  land(g, piece, scale) {
    const { box, trees } = piece, { thin } = scale;
    flood(g, box, GROUND[piece.kinds[0]]);
    g.lineCap = g.lineJoin = 'round';
    for (const [kind, shape, edge] of laid(piece, scale)) {
      const rim = RIM[kind];
      if (kind === 'water') edged(g, edge, GROUND.bank, 4);
      if (rim) edged(g, edge, rim, 3 * thin);
      filled(g, shape, GROUND[kind], thin / 2);
      if (kind === 'grass') {
        within(g, shape, () => strewn(box, 11, 11, (x, z, n) => {
          blot(g, x, z, 3 + chance(n + 2) * 8, n);
          g.fillStyle = chance(n + 3) > .5 ? 'rgba(210,250,130,.24)' : 'rgba(40,130,30,.15)';
          g.fill();
        }));
      }
      if (kind === 'water' || kind === 'lava') {
        within(g, shape, () => {
          edged(g, edge, kind === 'water' ? 'rgba(170,236,255,.6)' : 'rgba(255,214,110,.75)', 4.4);
          edged(g, edge, 'rgba(255,255,255,.85)', 3 * thin);
        });
      }
    }
    if (!piece.level) {
      veil(g, box, 1, (x, z) => {
        const light = lightOn(piece.slopeAt(x, z)), high = clamp01(piece.heightAt(x, z) / 70);
        return light < .98 ? [6, 70, 60, (1 - light) * .85] : [250, 255, 200, (light - 1) * 2 + high * .35];
      });
    }

    const pens = plan(builtOf(piece, 'pen'));
    filled(g, pens, 'rgba(255,255,255,.2)');
    dashed(g, pens, 'rgba(255,255,255,.9)', 1.5 * thin, 2 * thin, 3 * thin);
    for (const b of builtOf(piece, 'field')) {
      upon(g, b, (long, wide) => {
        g.fillStyle = '#ffd94f';
        g.fillRect(-long, -wide, 2 * long, 2 * wide);
        g.fillStyle = 'rgba(214,150,20,.55)';
        for (let at = -wide; at < wide - .01; at += Math.max(1, 3 * thin)) g.fillRect(-long, at, 2 * long, Math.max(.4, 1.2 * thin));
      });
    }
    roads(g, piece, 'rgba(120,110,60,.5)', 2 * thin);
    roads(g, piece, ROAD);
    for (const b of builtOf(piece, 'bridge', 'dock')) {
      upon(g, b, (long, wide) => {
        g.fillStyle = '#e9b06a';
        g.fillRect(-long, -wide, 2 * long, 2 * wide);
        g.strokeStyle = '#8a4f14';
        g.lineWidth = thin * .7;
        g.beginPath();
        for (let at = -long + 1; at < long; at += Math.max(1, 3 * thin)) { g.moveTo(at, -wide); g.lineTo(at, wide); }
        g.stroke();
        g.lineWidth = 1.4 * thin;
        g.strokeRect(-long, -wide, 2 * long, 2 * wide);
      });
    }

    g.fillStyle = SHADE;
    g.beginPath();
    for (const { x, z, r } of trees) { g.moveTo(x + r * 1.4, z + r * .5); g.arc(x + r * .35, z + r * .5, r * 1.05, 0, TURN); }
    g.fill();
    for (const { x, z, r } of trees) {
      disc(g, x, z, r, radial(g, x - r * .35, z - r * .4, 0, r * 1.45, [0, '#d6ff8a'], [.45, '#3fa030'], [1, '#0f5f28']));
    }

    const walls = builtOf(piece, 'wall', 'gate', 'brick'), high = [...walls, ...builtOf(piece, 'house', 'tent', 'keep', 'engine')];
    g.save();
    g.translate(2 * thin, 2.8 * thin);
    filled(g, plan(high, thin), SHADE);
    g.restore();
    filled(g, plan(builtOf(piece, 'fence'), thin * .8), '#b06a24');
    for (const b of builtOf(piece, 'house')) roof(g, b, '#ff9a6b', '#dc4a2a', thin);
    for (const b of builtOf(piece, 'tent')) roof(g, b, '#ffffff', '#ff6f5a', thin);
    for (const b of builtOf(piece, 'engine')) roof(g, b, '#dba266', '#8a5320', thin);
    filled(g, plan(walls, 2.6 * thin), '#7f98a5');
    filled(g, plan(walls, 1.2 * thin), '#f7fcfe');
    for (const b of builtOf(piece, 'gate')) upon(g, b, (long, wide) => { g.fillStyle = ROAD; g.fillRect(-long * .45, -wide - 3 * thin, long * .9, 2 * wide + 6 * thin); });
    for (const b of builtOf(piece, 'keep')) roof(g, b, '#7cc6f5', '#1a72c8', thin);
    for (const { x, z, halfX, halfZ } of builtOf(piece, 'tower')) {
      const r = Math.max(halfX, halfZ) + 1.5 * thin;
      disc(g, x + r * .25, z + r * .35, r * 1.05, SHADE);
      disc(g, x, z, r, radial(g, x - r * .35, z - r * .4, 0, r * 1.4, [0, '#d4efff'], [.55, '#3a92e0'], [1, '#0f529c']));
    }
    const sites = plan(builtOf(piece, 'site'));
    filled(g, sites, 'rgba(255,255,255,.35)');
    dashed(g, sites, '#ff8a00', 2 * thin, 3 * thin, 2.5 * thin);
  },

  signs: {
    folk: (g) => drop(g, circle(g), 3.4, '#ffd92e', '#c98a00'),
    ally: (g) => drop(g, square(g), 3.6, '#49b6ff', '#0b5fb0'),
    foe: (g) => drop(g, lozenge(g), 3.9, '#ff4a2c', '#a51400'),
    goal(g) {
      shaded(g, '#ffffff', 6, () => ring(g, 0, 0, 7, 2, '#ffb300'));
      ring(g, 0, 0, 7, .5, '#fff6d8');
      disc(g, 0, 0, 1.6, '#ffb300');
    },
    you(g) {
      const arrow = () => { g.beginPath(); g.moveTo(0, -9.8); g.lineTo(6.2, 6.8); g.quadraticCurveTo(0, 2.6, -6.2, 6.8); g.closePath(); };
      shaded(g, '#003f66', 4, () => { arrow(); g.fillStyle = linear(g, 0, -8.5, 0, 8.5, [0, '#ffffff'], [1, '#9fe0ff']); g.fill(); });
      g.lineWidth = 1;
      g.lineJoin = 'round';
      g.strokeStyle = DEEP;
      g.stroke();
    },
  },
  pin(g, mark, hostile) {
    const ink = hostile ? '#b3210a' : DEEP;
    shaded(g, 'rgba(0,60,100,.7)', 4, () => disc(g, 0, 0, 8.2, '#ffffff'), 0, 1);
    disc(g, 0, 0, 7.4, linear(g, 0, -7.4, 0, 7.4, [0, '#ffffff'], [.5, hostile ? '#ffe0d8' : '#d9f2ff'], [1, hostile ? '#ffb8a6' : '#a6def8']));
    ring(g, 0, 0, 8.2, .7, ink);
    emblem(g, mark, 0, 0, 10.5, ink);
  },
  find(g, mark) {
    emblem(g, mark, 0, 0, 9, '#ffffff', 7);
    emblem(g, mark, 0, 0, 9, DEEP, 2.2);
  },
  marked(g, strength) {
    ring(g, 0, 0, 7.6, 3, `rgba(255,255,255,${.7 * strength})`);
    ring(g, 0, 0, 7.6, 1.6, `rgba(230,40,10,${strength})`);
  },

  dial(g) {
    g.strokeStyle = 'rgba(10,90,134,.7)';
    g.lineWidth = 1;
    rays(g, 72, 104, 108);
    g.stroke();
    g.strokeStyle = DEEP;
    g.lineWidth = 2;
    rays(g, 12, 104, 111, (i) => i % 3 === 0);
    g.stroke();
  },
  letter: (g, wind) => letters(g, wind, 0, 1, '700 19px Signika', wind === 'N' ? '#d23a1a' : '#07415f', '#ffffff'),
  light(g, night) {
    disc(g, 0, 0, 24, night
      ? radial(g, 0, 0, 0, 24, [0, 'rgba(235,246,255,.95)'], [.35, 'rgba(170,205,255,.55)'], [1, 'rgba(120,170,255,0)'])
      : radial(g, 0, 0, 0, 24, [0, '#ffffff'], [.25, '#fff6b8'], [.5, 'rgba(255,210,58,.75)'], [1, 'rgba(255,176,0,0)']));
    if (night) {
      disc(g, 0, 0, 7, '#f2f8ff');
      disc(g, 3.4, -1.8, 6, '#7ea6d8');
      return;
    }
    g.strokeStyle = 'rgba(255,255,255,.7)';
    g.lineWidth = 1.2;
    rays(g, 4, 0, 30);
    g.stroke();
    disc(g, 0, 0, 5.5, '#ffffff');
  },
  bead(g, what) {
    const [colour, dark] = { foe: ['#ff4a2a', '#a51400'], raid: ['#ff8a00', '#9a4200'], goal: ['#ffb300', '#a86a00'], home: ['#1b8fe0', '#0b4f8c'] }[what], mark = BEAD_MARKS[what];
    drop(g, what === 'foe' ? lozenge(g) : circle(g), mark ? 7.6 : 5.6, colour, dark);
    if (mark) emblem(g, mark, 0, .4, 9.5, '#ffffff', 2.2);
  },
};
