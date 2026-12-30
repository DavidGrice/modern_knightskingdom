// What the painters of covers, of stones and of maps have in common. A fill is told as its stops: `[0, '#000'], [1, '#fff']`.
import type { Bead } from '@/lib/mapMarks';
import { MARKS, type Mark, type MarkName } from '@/lib/marks';
import { memoEach } from '@/lib/memo';
import { SIDES } from './skin';

type Pen = CanvasRenderingContext2D;
export type Stop = readonly [at: number, colour: string];

export const TURN = Math.PI * 2;

function stopped(fill: CanvasGradient, stops: readonly Stop[]): CanvasGradient {
  for (const [at, colour] of stops) fill.addColorStop(at, colour);
  return fill;
}
export const linear = (g: Pen, x0: number, y0: number, x1: number, y1: number, ...stops: Stop[]) =>
  stopped(g.createLinearGradient(x0, y0, x1, y1), stops);
export const radial = (g: Pen, x: number, y: number, from: number, to: number, ...stops: Stop[]) =>
  stopped(g.createRadialGradient(x, y, from, x, y, to), stops);
/** round a middle, from the angle `start` on */
export const conic = (g: Pen, x: number, y: number, start: number, ...stops: Stop[]) =>
  stopped(g.createConicGradient(start, x, y), stops);

type Fill = string | CanvasGradient | CanvasPattern;

const parts = (colour: string) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
/** a colour with so much of another in it, 0 to 1; all of them `#rrggbb` */
export function mixed(colour: string, other: string, much: number): string {
  const to = parts(other);
  return `#${parts(colour).map((part, i) => Math.round(part + (to[i] - part) * much).toString(16).padStart(2, '0')).join('')}`;
}
/** `colour` with so much white in it, or black where it is less than nothing */
export const tint = (colour: string, much: number): string => mixed(colour, much > 0 ? '#ffffff' : '#000000', Math.abs(much));
/** how light a colour is, 0 to 1 */
export const lightness = (colour: string): number => { const [r, g, b] = parts(colour); return (r * .3 + g * .59 + b * .11) / 255; };

export function disc(g: Pen, x: number, y: number, r: number, fill: Fill): void {
  g.beginPath();
  g.arc(x, y, r, 0, TURN);
  g.fillStyle = fill;
  g.fill();
}
/** a disc with a round hole in it */
export function hoop(g: Pen, x: number, y: number, outer: number, inner: number, fill: Fill): void {
  g.beginPath();
  g.arc(x, y, outer, 0, TURN);
  g.arc(x, y, inner, 0, TURN, true);
  g.fillStyle = fill;
  g.fill();
}
/** a round line */
export function ring(g: Pen, x: number, y: number, r: number, wide: number, colour: Fill): void {
  g.beginPath();
  g.arc(x, y, r, 0, TURN);
  g.lineWidth = wide;
  g.strokeStyle = colour;
  g.stroke();
}

/** `each` for `many` angles all the way round */
export function round(many: number, each: (angle: number, i: number) => void, from = 0): void {
  for (let i = 0; i < many; i++) each(from + (i * TURN) / many, i);
}

/** `draw` with its nought at x, y, turned by `angle` and `times` as large; what it sets on the pen is gone afterwards */
export function at(g: Pen, x: number, y: number, draw: () => void, { angle = 0, times = 1 } = {}): void {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.scale(times, times);
  draw();
  g.restore();
}

/** `draw` with a shadow under it, or a halo round it: `soft` is how far that reaches, in the units the pen draws in. (The canvas
 *  itself tells shadows in dots of its own, whatever its pen is set to.) */
export function shaded(g: Pen, colour: string, soft: number, draw: () => void, x = 0, y = 0): void {
  const { a, b } = g.getTransform(), dots = Math.hypot(a, b);
  g.save();
  g.shadowColor = colour;
  g.shadowBlur = soft * dots;
  g.shadowOffsetX = x * dots;
  g.shadowOffsetY = y * dots;
  draw();
  g.restore();
}

/** lines from the ring `from` to the ring `to`, so many of them all the way round, the first of them up, but for those to be left out */
export function rays(g: Pen, many: number, from: number, to: number, leaves: (i: number) => boolean = () => false): void {
  g.beginPath();
  round(many, (angle, i) => {
    if (leaves(i)) return;
    g.moveTo(Math.cos(angle) * from, Math.sin(angle) * from);
    g.lineTo(Math.cos(angle) * to, Math.sin(angle) * to);
  }, -Math.PI / 2);
}
/** a word or a letter with its middle at x, y, and a line round it if there is a second colour */
export function letters(g: Pen, words: string, x: number, y: number, font: string, colour: string, around?: string, wide = 4): void {
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (around) {
    g.lineWidth = wide;
    g.strokeStyle = around;
    g.strokeText(words, x, y);
  }
  g.fillStyle = colour;
  g.fillText(words, x, y);
}

/** a crescent that opens to the right, its outer edge `r` from nought */
export function crescent(g: Pen, r: number): void {
  const aside = r * .42, inner = r * .82, meet = (r * r - inner * inner + aside * aside) / (2 * aside), high = Math.sqrt(r * r - meet * meet);
  const from = Math.atan2(high, meet), to = Math.atan2(high, meet - aside);
  g.beginPath();
  g.arc(0, 0, r, from, -from);
  g.arc(aside, 0, inner, -to, to, true);
  g.closePath();
}
/** Words along a ring, their feet toward the middle, that begin and end as far from `angle` (0 is up, as a clock goes), and a line
 *  round them if there is a second colour. */
export function lettersRound(g: Pen, words: string, r: number, angle: number, font: string, colour: string, around?: string, wide = 4): void {
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  const long = (part: string) => g.measureText(part).width, all = long(words);
  const each = (set: (letter: string) => void) => [...words].forEach((letter, i) => {
    const far = long(words.slice(0, i)) + long(letter) / 2 - all / 2;
    at(g, 0, 0, () => set(letter), { angle: angle + far / r });
  });
  if (around) { // (round all of them first, or it would lie over the letter before)
    g.lineWidth = wide;
    g.strokeStyle = around;
    each((letter) => g.strokeText(letter, 0, -r));
  }
  g.fillStyle = colour;
  each((letter) => g.fillText(letter, 0, -r));
}

/** the marks on the ring round a map: what is told there of foes says so by its colour and its shape alone */
export const BEAD_MARKS: Readonly<Record<Bead, MarkName | null>> = { foe: null, raid: 'swords', goal: 'flag', home: 'keep' };

/** a star of `many` points, or whatever has as many corners as that and as many hollows between them; the first points up */
export function star(g: Pen, x: number, y: number, many: number, outer: number, inner: number): void {
  g.beginPath();
  for (let i = 0; i < many * 2; i++) {
    const angle = (i * Math.PI) / many - Math.PI / 2, r = i % 2 ? inner : outer;
    g.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  g.closePath();
}

/** a mark (lib/marks.ts) as shapes to paint: its body, and all of its lines */
export const markShapes = memoEach((name: MarkName) => {
  const { fill, cut, line }: Mark = MARKS[name];
  return { body: new Path2D(fill ?? ''), lines: new Path2D([cut, line].filter(Boolean).join('')) };
});
/** A mark in one colour, its middle at x, y: its body filled, or only outlined if it has lines that are cut into it. */
export function emblem(g: Pen, name: MarkName, x: number, y: number, wide: number, colour: string, line = 2.4): void {
  const { body, lines } = markShapes(name);
  g.save();
  g.translate(x - wide / 2, y - wide / 2);
  g.scale(wide / 24, wide / 24);
  g.lineJoin = g.lineCap = 'round';
  g.lineWidth = line;
  g.fillStyle = g.strokeStyle = colour;
  if (!(MARKS[name] as Mark).cut) g.fill(body);
  g.stroke(body);
  g.stroke(lines);
  g.restore();
}

type Point = readonly [number, number];

/** a line that runs smoothly through all of `points`, in short steps, twelve from each to the next */
export function curve(points: readonly Point[]): Point[] {
  const steps: Point[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const from = points[i], to = points[i + 1], before = points[i - 1] ?? from, after = points[i + 2] ?? to;
    for (let k = 0; k < 12; k++) {
      const t = k / 12;
      const between = (n: 0 | 1) => .5 * (2 * from[n] + (to[n] - before[n]) * t
        + (2 * before[n] - 5 * from[n] + 4 * to[n] - after[n]) * t * t + (3 * from[n] - before[n] - 3 * to[n] + after[n]) * t * t * t);
      steps.push([between(0), between(1)]);
    }
  }
  return [...steps, points[points.length - 1]];
}

export function polygon(g: Pen, corners: readonly Point[]): void {
  g.beginPath();
  corners.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

interface Castle {
  /** all of it, in one shape */
  walls: Path2D;
  /** the pointed roofs of its towers by themselves */
  roofs: Path2D;
  /** the gate and the windows */
  holes: Path2D;
}
/** A castle seen from in front, about a hundred units wide, the middle of its foot at 0, 0. (Made when first asked for: a
 *  Path2D is the browser's.) */
export function castle(): Castle {
  return (drawn ??= { walls: castleWalls(), roofs: castleRoofs(), holes: castleHoles() });
}
let drawn: Castle | null = null;

/** its towers from the back to the front: `[where, how wide, how high, how high its roof]` */
const TOWERS = [[-44, 11, 32, 17], [44, 11, 32, 17], [-9, 9, 40, 16], [9, 9, 40, 16], [-24, 9, 34, 0], [24, 9, 34, 0], [0, 13, 54, 23]] as const;

function roof(p: Path2D, x: number, wide: number, high: number, up: number): void {
  p.moveTo(x - wide * .52, -high - wide * .2);
  p.lineTo(x, -high - up);
  p.lineTo(x + wide * .52, -high - wide * .2);
  p.closePath();
}

function castleRoofs(): Path2D {
  const p = new Path2D();
  for (const [x, wide, high, up] of TOWERS) if (up) roof(p, x, wide, high, up);
  return p;
}

function castleWalls(): Path2D {
  const p = new Path2D();
  /** a parapet of `many` merlons and gaps, `wide` across, on the height y */
  const teeth = (x: number, wide: number, y: number, many: number, high: number) => {
    p.rect(x - wide / 2, -y - high, wide, high);
    for (let i = 0; i < many; i += 2) p.rect(x - wide / 2 + (i * wide) / many, -y - high * 2, wide / many, high * 1.05);
  };
  p.rect(-44, -20, 34, 20);
  p.rect(10, -20, 34, 20);
  p.rect(-10, -26, 20, 26);
  teeth(-27, 34, 20, 11, 1.8);
  teeth(27, 34, 20, 11, 1.8);
  for (const [x, wide, high, up] of TOWERS) {
    p.rect(x - wide / 2, -high, wide, high);
    teeth(x, wide * 1.25, high, 5, wide * .17);
    if (!up) continue;
    roof(p, x, wide, high, up);
    p.rect(x - .3, -high - up - 6, .6, 7); // the pole, and its flag
    p.moveTo(x, -high - up - 6);
    p.lineTo(x + 6, -high - up - 4.3);
    p.lineTo(x, -high - up - 2.6);
    p.closePath();
  }
  return p;
}

function castleHoles(): Path2D {
  const p = new Path2D();
  p.moveTo(-4.5, 0);
  p.lineTo(-4.5, -9);
  p.arc(0, -9, 4.5, Math.PI, 0);
  p.lineTo(4.5, 0);
  p.closePath();
  for (const [x, y] of [[0, -48], [-9, -34], [9, -34], [-44, -25], [44, -25], [-24, -28], [24, -28]]) {
    p.rect(x - .8, y - 4, 1.6, 4.5);
  }
  return p;
}

/* ---------- stones (skin.ts, `Stones`) ---------- */
/** a number from 0 to 1 that is always the same for the same `n` */
export function chance(n: number): number {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Where a stone `s` wide begins and ends if it keeps `gap` clear at the sides where its plate ends: left, top, how wide, how high. */
export function within(s: number, on: number, gap: number): [x: number, y: number, wide: number, high: number] {
  const x = on & SIDES.left ? 0 : gap, y = on & SIDES.above ? 0 : gap;
  return [x, y, (on & SIDES.right ? s : s - gap) - x, (on & SIDES.below ? s : s - gap) - y];
}

/** Paints along the sides where a plate ends: `lit` those the light falls on (left and above), `dark` the two others. */
export function edges(g: Pen, s: number, on: number, wide: number, lit: Fill, dark: Fill): void {
  g.fillStyle = dark;
  if (!(on & SIDES.below)) g.fillRect(0, s - wide, s, wide);
  if (!(on & SIDES.right)) g.fillRect(s - wide, 0, wide, s);
  g.fillStyle = lit;
  if (!(on & SIDES.above)) g.fillRect(0, 0, s, wide);
  if (!(on & SIDES.left)) g.fillRect(0, 0, wide, s);
}

/** corners rounded only where two such sides meet: for `roundRect` */
export const corners = (on: number, r: number): number[] => (
  [SIDES.left | SIDES.above, SIDES.above | SIDES.right, SIDES.right | SIDES.below, SIDES.below | SIDES.left].map((two) => (on & two ? 0 : r))
);
