import { mulberry32 } from '@/lib/rng';
import { at, castle, curve, disc, linear, polygon, ring, round, type Stop } from '../paint';
import type { CoverView } from '../skin';

type Pen = CanvasRenderingContext2D;
type Dice = () => number;

const INK = '#2b1709', RED = '#a3211a', BLUE = '#1f4a9c';
const GOLD: Stop[] = [[0, '#fff1b8'], [.2, '#d9a431'], [.4, '#f7dc82'], [.6, '#c08a1e'], [.8, '#fbe9a4'], [1, '#c08a1e']];

/** Illuminated Vellum: a page of the chronicle, ruled for the words, with a miniature for the knight and a vine that climbs
 *  up its edge. */
export function cover(g: Pen, view: CoverView): void {
  const dice = mulberry32(31);
  if (view.page) ruled(g, view, dice);
  at(g, view.cx + 3, view.cy, () => miniature(g, dice), { times: view.page ? 1 : .9 }); // (on a small screen the name stands close above it)
  for (const stem of vines(view)) vine(g, stem);
}

/** faint red lines, as a scribe rules them before writing */
function ruled(g: Pen, { h, page }: CoverView, dice: Dice): void {
  g.strokeStyle = 'rgba(163,33,26,.28)';
  g.lineWidth = 1.3;
  g.beginPath();
  for (let y = 96; y < h - 40; y += 42) {
    g.moveTo(92, y + (dice() - .5) * 2);
    g.lineTo(page + 40, y + (dice() - .5) * 2);
  }
  for (const x of [96, 104, page + 30, page + 38]) {
    g.moveTo(x, 40);
    g.lineTo(x + 1, h - 40);
  }
  g.stroke();
}

/* ---------- the miniature: a gold arch, a chequered heaven, hills and two castles. Its nought is its middle ---------- */
const HALF = 347, TOP = -340, FOOT = 422;

/** the frame's arch, `within` it by so much */
function arch(within: number): Path2D {
  const p = new Path2D(), side = HALF - within, spring = TOP + 230;
  p.moveTo(-side, FOOT - within);
  p.lineTo(-side, spring);
  p.bezierCurveTo(-side, spring - 130, -side + 120, TOP + 26 + within, 0, TOP - 18 + within);
  p.bezierCurveTo(side - 120, TOP + 26 + within, side, spring - 130, side, spring);
  p.lineTo(side, FOOT - within);
  p.closePath();
  return p;
}

function miniature(g: Pen, dice: Dice): void {
  const gold = linear(g, -393, -360, 387, 460, ...GOLD);
  const box = (out: number) => [-HALF - out, TOP - out, (HALF + out) * 2, FOOT - TOP + out * 2] as const;

  g.fillStyle = BLUE;
  g.fillRect(...box(12));
  g.strokeStyle = '#f3e3bd';
  g.lineWidth = 1.6;
  at(g, -HALF + 62, TOP + 62, () => whorl(g));
  at(g, HALF - 62, TOP + 62, () => whorl(g), { times: -1 });

  g.fillStyle = gold;
  g.fill(arch(-10));
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.stroke(arch(-10));
  g.save();
  g.clip(arch(8));
  heaven(g, gold);
  hill(g, 160, .4, '#7fa65a', '#48702c', dice);
  at(g, -253, 200, () => town(g), { times: 2.5 });
  at(g, 245, 200, () => town(g), { times: 1.9 });
  hill(g, 290, 2.6, '#5f8a45', '#2f5620', dice);
  hill(g, 370, .9, '#48702c', '#27491a', dice);
  g.restore();
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.stroke(arch(8));

  at(g, 0, -272, () => sun(g));
  g.lineWidth = 7;
  g.strokeStyle = gold;
  g.strokeRect(...box(12));
  g.lineWidth = 1.6;
  g.strokeStyle = INK;
  g.strokeRect(...box(16));
  g.strokeRect(...box(8));
}

/** four fine lines that wind outwards from one point */
function whorl(g: Pen): void {
  g.beginPath();
  for (let k = 0; k < 4; k++) {
    for (let t = 0; t < 22; t++) {
      const a = t * .32 + k * 1.57, far = 50 - t * 2.1;
      if (t) g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
      else g.moveTo(Math.cos(a) * far, Math.sin(a) * far);
    }
  }
  g.stroke();
}

/** a sky of gold, red and blue lozenges, a point in each */
function heaven(g: Pen, gold: CanvasGradient): void {
  const wide = 34, colours = [gold, '#b32a20', '#2457ae'];
  g.lineWidth = 1.2;
  g.strokeStyle = 'rgba(43,23,9,.75)';
  for (let j = 0; j < 29; j++) {
    for (let i = 0; i < 25; i++) {
      const x = -HALF + (i - 1) * wide + (j % 2 ? 0 : wide / 2), y = TOP - 47 + (j * wide) / 2, colour = (i * 2 + j) % 3;
      polygon(g, [[x, y - wide / 2], [x + wide / 2, y], [x, y + wide / 2], [x - wide / 2, y]]);
      g.fillStyle = colours[colour];
      g.fill();
      g.stroke();
      disc(g, x, y, 2.6, colour ? '#f6d873' : RED);
    }
  }
}

/** a rolling hill about the height `y`, with tufts of grass */
function hill(g: Pen, y: number, shift: number, colour: string, grass: string, dice: Dice): void {
  g.beginPath();
  g.moveTo(-HALF - 10, FOOT + 10);
  for (let x = -10; x <= HALF * 2 + 10; x += 8) g.lineTo(x - HALF, y + Math.sin(x * .0095 + shift) * 34);
  g.lineTo(HALF + 10, FOOT + 10);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
  g.lineWidth = 2.4;
  g.strokeStyle = INK;
  g.stroke();
  g.lineWidth = 1.2;
  g.strokeStyle = grass;
  g.beginPath();
  for (let i = 0; i < 120; i++) {
    const x = (dice() * 2 - 1) * HALF, foot = y + 40 + dice() * (FOOT - y);
    g.moveTo(x - 7, foot);
    g.quadraticCurveTo(x - 3, foot - 9, x, foot);
    g.quadraticCurveTo(x + 3, foot - 9, x + 7, foot);
  }
  g.stroke();
}

function town(g: Pen): void {
  const { walls, roofs, holes } = castle();
  g.lineJoin = 'round';
  g.lineWidth = 1.8;
  g.strokeStyle = INK;
  g.stroke(walls);
  g.fillStyle = '#fbf1d6';
  g.fill(walls);
  g.fillStyle = '#2457ae';
  g.fill(roofs);
  g.lineWidth = .8;
  g.stroke(roofs);
  g.fillStyle = INK;
  g.fill(holes);
  g.lineWidth = .4;
  g.strokeStyle = 'rgba(43,23,9,.5)';
  g.beginPath();
  for (let y = -3; y > -20; y -= 3.4) { // the courses of its stones
    g.moveTo(-43, y);
    g.lineTo(-11, y);
    g.moveTo(11, y);
    g.lineTo(43, y);
  }
  g.stroke();
}

/** a sun with a face */
function sun(g: Pen): void {
  const to = (a: number, far: number) => [Math.cos(a) * far, Math.sin(a) * far] as const;
  g.lineWidth = 1.6;
  g.strokeStyle = INK;
  round(20, (a, i) => {
    g.beginPath();
    g.moveTo(...to(a - .1, 40));
    g.quadraticCurveTo(...to(a - .12, 56), ...to(a, i % 2 ? 62 : 78));
    g.quadraticCurveTo(...to(a + .02, 54), ...to(a + .1, 40));
    g.fillStyle = i % 2 ? '#c5341f' : '#f2c744';
    g.fill();
    g.stroke();
  });
  disc(g, 0, 0, 39, '#f7d873');
  ring(g, 0, 0, 39, 2.2, INK);
  for (const side of [-1, 1]) {
    disc(g, 11 * side, -5, 2.4, INK);
    disc(g, 20 * side, 8, 5, 'rgba(197,52,31,.45)');
  }
  g.lineCap = 'round';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(-18, -8);
  g.quadraticCurveTo(-12, -14, -5, -8);
  g.moveTo(5, -8);
  g.quadraticCurveTo(12, -14, 18, -8);
  g.moveTo(0, -6);
  g.lineTo(-3, 8);
  g.lineTo(3, 9);
  g.moveTo(-10, 18);
  g.quadraticCurveTo(0, 25, 10, 18);
  g.stroke();
}

/* ---------- the vine ---------- */
type Stem = readonly (readonly [number, number])[];

/** up the edge and along the head of the page, and along its foot; on a small screen at the very edge of it */
function vines({ w, h, page }: CoverView): Stem[] {
  const [y0, y1, y2, y3, y4, y5] = [.978, .822, .667, .511, .356, .2].map((down) => down * h);
  if (!page) {
    return [[[-4, h + 6], [14, y1], [-4, y2], [16, y3], [-4, y4], [12, y5], [-6, -10]], [[w + 4, -10], [w - 14, y5], [w + 4, y4], [w - 16, y3], [w + 4, y2], [w - 12, y1], [w + 6, h + 6]]];
  }
  const along = (part: number) => 60 + (page - 30) * part;
  return [
    [[46, y0], [30, y1], [58, y2], [30, y3], [58, y4], [32, y5], [60, 70], [along(.143), 34], [along(.349), 46], [along(.571), 28], [along(.794), 44], [page + 30, 30]],
    [[46, y0], [along(.19), h - 32], [along(.413), h - 20], [along(.651), h - 38], [along(.873), h - 22], [page + 80, h - 36]],
  ];
}

const LEAVES = ['#5f8a45', '#7fa65a', '#5f8a45', '#b32a20', '#5f8a45', '#7fa65a', '#5f8a45', '#2457ae'];

function vine(g: Pen, stem: Stem): void {
  const steps = curve(stem);
  g.beginPath();
  steps.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.lineCap = 'round';
  g.lineWidth = 7;
  g.strokeStyle = INK;
  g.stroke();
  g.lineWidth = 4;
  g.strokeStyle = '#5f8a45';
  g.stroke();

  const gold = linear(g, 0, 0, 780, 820, ...GOLD);
  for (let n = 0, i = 3; i < steps.length - 1; n++, i += 9) {
    const [x, y] = steps[i], [nextX, nextY] = steps[i + 1];
    const along = Math.atan2(nextY - y, nextX - x), side = n % 2 ? -1 : 1;
    for (const [aside, long] of [[.62, 25], [-.62, 25], [0, 36]]) {
      at(g, x, y, () => leaf(g, long, LEAVES[n % LEAVES.length]), { angle: along + side * 1.05 + aside });
    }
    if (n % 3) continue;
    const berry = along - side * 1.3, bx = x + Math.cos(berry) * 19, by = y + Math.sin(berry) * 19;
    disc(g, bx, by, 6.5, gold);
    ring(g, bx, by, 6.5, 1.3, INK);
  }
}

function leaf(g: Pen, long: number, colour: string): void {
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(long * .3, -long * .7, long * .9, -long * .5, long * 1.1, 0);
  g.bezierCurveTo(long * .9, long * .5, long * .3, long * .7, 0, 0);
  g.fillStyle = colour;
  g.fill();
  g.lineWidth = 1.3;
  g.strokeStyle = INK;
  g.stroke();
  g.beginPath();
  g.moveTo(2, 0);
  g.lineTo(long * .85, 0);
  g.strokeStyle = 'rgba(255,240,200,.8)';
  g.stroke();
}
