import { mulberry32 } from '@/lib/rng';
import { at, disc, polygon, radial, round, TURN } from '../paint';
import type { CoverView } from '../skin';

type Pen = CanvasRenderingContext2D;
type Dice = () => number;

const INK = '#16202a', YELLOW = '#f6c915', RED = '#c9281c', BLUE = '#1560b0', GREEN = '#2f8f46';
const GREYS = ['#a4aab0', '#aeb4ba', '#9aa0a6', '#a9afb5'] as const;
/** how far below the emblem's middle the castle stands on its plate */
const FOOT = 342;

/** Master Builder: the lid of the box. A castle put together brick by brick on its green plate, a sunny sky behind it, and
 *  at the left the yellow page of the booklet. */
export function cover(g: Pen, view: CoverView): void {
  sky(g, view);
  at(g, view.cx, view.cy + FOOT, () => castle(g, mulberry32(9)));
  plate(g, view);
  if (view.page) leaf(g, view);
}

function sky(g: Pen, { w, h, cx, cy }: CoverView): void {
  g.fillStyle = radial(g, cx, cy, 60, 1150, [0, '#e4f6ff'], [.45, '#8fd2f5'], [1, '#2f8fd6']);
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.26)';
  const far = Math.hypot(w, h);
  round(28, (a) => {
    polygon(g, [[cx, cy], [cx + Math.cos(a) * far, cy + Math.sin(a) * far], [cx + Math.cos(a + .1) * far, cy + Math.sin(a + .1) * far]]);
    g.fill();
  });
}

/* ---------- the castle: its nought is the middle of its foot ---------- */
/** a brick seen from in front: how wide a stud of it is, and how high it is */
const WIDE = 25, HIGH = 30;

/** `colour` with so much white in it, or black where it is less than nothing */
function tint(colour: string, much: number): string {
  const parts = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
  return `rgb(${parts.map((part) => Math.round(much > 0 ? part + (255 - part) * much : part * (1 + much)))})`;
}

/** a brick `many` studs wide, its upper left corner at x, y; its studs are to be seen where nothing stands on it */
function brick(g: Pen, x: number, y: number, many: number, colour: string, bare: boolean): void {
  const lit = tint(colour, .42), dark = tint(colour, -.3), wide = many * WIDE;
  const box = (left: number, top: number, across: number, down: number, fill: string) => {
    g.fillStyle = fill;
    g.fillRect(left, top, across, down);
  };
  g.lineWidth = 2;
  g.strokeStyle = INK;
  for (let i = 0; bare && i < many; i++) {
    const left = x + (i + .19) * WIDE;
    box(left, y - 6.5, WIDE * .62, 7, colour);
    box(left, y - 6.5, WIDE * .15, 7, lit);
    box(left + WIDE * .47, y - 6.5, WIDE * .15, 7, dark);
    g.strokeRect(left, y - 6.5, WIDE * .62, 7);
  }
  box(x, y, wide, HIGH, colour);
  box(x, y, wide, 3.5, lit);
  box(x, y, 3, HIGH, lit);
  box(x, y + HIGH - 4, wide, 4, dark);
  box(x + wide - 3, y, 3, HIGH, dark);
  g.strokeRect(x, y, wide, HIGH);
}

/** a wall in bond, `many` studs wide and so many rows high, from x to the right; with merlons on it if it has `teeth` */
function wall(g: Pen, dice: Dice, x: number, many: number, rows: number, teeth: boolean): void {
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < many;) {
      const long = Math.min(many - i, i === 0 && row % 2 ? 2 : [2, 3, 4, 4][Math.floor(dice() * 4)]);
      brick(g, x + i * WIDE, -(row + 1) * HIGH, long, GREYS[Math.floor(dice() * 4)], row === rows - 1);
      i += long;
    }
  }
  if (teeth) merlons(g, x, many, rows);
}
function merlons(g: Pen, x: number, many: number, rows: number): void {
  for (let i = 0; i + 1 < many; i += 3) brick(g, x + i * WIDE, -(rows + 1) * HIGH, 2, GREYS[1], true);
}

/** a pole that stands on the height y, and its flag to the right of it, or to the left */
function flag(g: Pen, x: number, y: number, colour: string, to: 1 | -1): void {
  at(g, x, y, () => {
    g.fillStyle = '#6a7178';
    g.fillRect(-2.5, -84, 5, 86);
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.strokeRect(-2.5, -84, 5, 86);
    g.scale(to, 1);
    g.beginPath();
    g.moveTo(3, -82);
    g.quadraticCurveTo(28, -92, 46, -80);
    g.quadraticCurveTo(60, -72, 78, -78);
    g.lineTo(64, -58);
    g.lineTo(78, -40);
    g.quadraticCurveTo(58, -34, 44, -42);
    g.quadraticCurveTo(26, -52, 3, -44);
    g.closePath();
    g.fillStyle = colour;
    g.fill();
    g.lineWidth = 3;
    g.lineJoin = 'round';
    g.stroke();
  });
}

function castle(g: Pen, dice: Dice): void {
  wall(g, dice, -21 * WIDE, 42, 7, true);
  for (const side of [-1, 1] as const) { // the towers at its ends, wider at the top
    const x = (side * 18 - 3) * WIDE;
    wall(g, dice, x, 6, 13, false);
    brick(g, x - WIDE, -14 * HIGH, 8, '#7f868d', true);
    merlons(g, x - WIDE, 8, 14);
    flag(g, x + 3 * WIDE, -15 * HIGH, side < 0 ? RED : BLUE, side < 0 ? 1 : -1);
  }
  for (const side of [-1, 1] as const) { // two with stepped roofs
    const x = (side * 9.5 - 2.5) * WIDE;
    wall(g, dice, x, 5, 15, false);
    for (let step = 0; step < 4; step++) brick(g, x + (step - 1) * WIDE, -(16 + step) * HIGH, 7 - step * 2, BLUE, true);
    flag(g, x + 2.5 * WIDE, -19 * HIGH + 6, YELLOW, side < 0 ? 1 : -1);
  }
  wall(g, dice, -7 * WIDE, 14, 10, true);

  g.fillStyle = '#26323d';
  g.beginPath(); // the gate
  g.moveTo(-90, 0);
  g.lineTo(-90, -190);
  g.arc(0, -190, 90, Math.PI, 0);
  g.lineTo(90, 0);
  g.closePath();
  g.fill();
  g.lineWidth = 9;
  g.strokeStyle = '#6a7178';
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.stroke();
  g.lineWidth = 3;
  for (const [along, up] of [[18, 8], [9.5, 10], [18, 5]]) {
    for (const x of [-along * WIDE, along * WIDE]) {
      g.fillRect(x - 11, -up * HIGH - 20, 22, 48);
      g.strokeRect(x - 11, -up * HIGH - 20, 22, 48);
    }
  }
}

/** the plate it stands on, seen a little from above: its studs grow towards whoever looks */
function plate(g: Pen, { w, h, cx, cy }: CoverView): void {
  const top = cy + FOOT;
  g.fillStyle = GREEN;
  g.fillRect(0, top, w, h - top);
  g.lineWidth = 1.2;
  g.strokeStyle = 'rgba(16,50,26,.75)';
  for (let row = 0; ; row++) {
    const t = row / 7, y = top + 12 + t * t * 130 + t * 26, large = 1 + t * .75, apart = WIDE * 1.08 * large;
    if (y - 6 * large > h) break;
    const drawn = (x: number, down: number, high: number, fill: string) => {
      g.beginPath();
      g.ellipse(x, y + down * large, 9 * large, high * large, 0, 0, TURN);
      g.fillStyle = fill;
      g.fill();
    };
    const left = Math.ceil(cx / apart);
    for (let x = cx - (left - .5) * apart; x < w + apart; x += apart) {
      drawn(x + 1.5 * large, 5, 5.6, '#1d6330');
      drawn(x, 2.5, 5.2, GREEN);
      drawn(x, 0, 5.2, '#4db164');
      g.stroke();
    }
  }
  g.fillStyle = INK;
  g.fillRect(0, top - 2, w, 4);
}

/** the page that the words stand on: yellow, with studs, and cut on the slant */
function leaf(g: Pen, { h, page }: CoverView): void {
  const edge = [[-20, -20], [page + 4, -20], [page - 96, h + 20], [-20, h + 20]] as const;
  g.save();
  g.shadowColor = 'rgba(5,30,60,.4)';
  g.shadowBlur = 26;
  polygon(g, edge);
  g.fillStyle = YELLOW;
  g.fill();
  g.restore();
  g.save();
  polygon(g, edge);
  g.clip();
  g.globalAlpha = .5;
  g.lineWidth = 2.4;
  g.strokeStyle = '#ffeb9a';
  for (let y = 14; y < h + 13; y += 44) {
    for (let x = 14; x < page + 13; x += 44) {
      disc(g, x + 2, y + 3, 13, '#d9aa06');
      disc(g, x, y, 13, YELLOW);
      g.beginPath();
      g.arc(x, y, 11.5, 3.3, 5.3);
      g.stroke();
    }
  }
  g.restore();
  polygon(g, edge);
  g.lineWidth = 5;
  g.strokeStyle = INK;
  g.stroke();
}
