import { mulberry32 } from '@/lib/rng';
import { at, castle, disc, linear, polygon, radial, ring, round, TURN, type Stop } from '../paint';
import type { CoverView } from '../skin';

type Pen = CanvasRenderingContext2D;
type Dice = () => number;

const GOLD: Stop[] = [[0, '#fff0c0'], [.25, '#dcb257'], [.45, '#f8df9c'], [.7, '#b98a34'], [1, '#fff0c0']];

/** Celestial Almanac: the heavens over a sleeping castle: the river of stars, and a great wheel with the sun's rays round
 *  it and the moon's month on it. */
export function cover(g: Pen, view: CoverView): void {
  const { w, h, cx, cy, page } = view;
  heavens(g, view, mulberry32(44));
  at(g, cx, cy, () => wheel(g, page ? 1 : .3), { times: page ? 1 : .85 }); // (on a small screen the name stands over its rays)
  if (page) at(g, cx - 584, cy + 120, () => constellation(g));
  hills(g, view, cy + 264, 38, '#2a1a5e', 'rgba(233,196,106,.42)', .5);
  at(g, cx - (page ? 450 : 310), cy + 304, () => sleeping(g), { times: page ? 2.7 : 2.1 });
  hills(g, view, cy + 352, 46, '#1c1348', 'rgba(233,196,106,.7)', 2.3);
  if (!page) return;
  g.fillStyle = linear(g, 0, 0, page + 40, 0, [0, 'rgba(10,7,38,.5)'], [1, 'rgba(10,7,38,0)']);
  g.fillRect(0, 0, w, h);
}

/** a star with four points */
function star(g: Pen, x: number, y: number, far: number, colour: string): void {
  polygon(g, Array.from({ length: 8 }, (_, i) => {
    const a = (i * TURN) / 8 - TURN / 4, r = i % 2 ? far * .16 : far;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  }));
  g.fillStyle = colour;
  g.fill();
}

function heavens(g: Pen, { w, h }: CoverView, dice: Dice): void {
  g.fillStyle = linear(g, 0, 0, 0, h, [0, '#0a0726'], [.45, '#1c1552'], [.75, '#4a1f63'], [1, '#7a2a5a']);
  g.fillRect(0, 0, w, h);
  /** a spot on the river of stars, which runs from the left up to the right */
  const along = (t: number, aside: number) => [-60 + t * (w + 120), h * (.69 - t * .62) + aside] as const;

  g.save();
  g.globalCompositeOperation = 'screen';
  for (let i = 0; i < 60; i++) {
    const [x, y] = along(dice(), (dice() - .5) * 190), far = 70 + dice() * 150;
    g.fillStyle = radial(g, x, y, 0, far, [0, `rgba(${['120,90,230', '210,90,170', '60,140,200'][i % 3]},.1)`], [1, 'rgba(0,0,0,0)']);
    g.fillRect(x - far, y - far, far * 2, far * 2);
  }
  for (let i = 0; i < 1300; i++) {
    const [x, y] = dice() < .6 ? along(dice(), (dice() + dice() + dice() - 1.5) * 180) : [dice() * w, dice() * h * .78];
    const green = 238 + Math.floor(dice() * 17), blue = 200 + Math.floor(dice() * 55);
    disc(g, x, y, .4 + dice() * dice() * 1.7, `rgba(255,${green},${blue},${.2 + dice() * .75})`);
  }
  g.restore();
  for (let i = 0; i < 34; i++) star(g, dice() * w, dice() * h * .69, 6 + dice() * 14, `rgba(255,240,192,${.4 + dice() * .6})`);
}

/* ---------- the wheel: its nought is its middle ---------- */
const to = (angle: number, far: number) => [Math.cos(angle) * far, Math.sin(angle) * far] as const;

/** `bright`: how much of their gold the rays have */
function wheel(g: Pen, bright: number): void {
  const gold = linear(g, -390, -360, 390, 420, ...GOLD);
  g.fillStyle = gold;
  g.strokeStyle = gold;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.globalAlpha = bright;
  round(48, (a, i) => { // straight rays, and wavy ones between them
    if (i % 2) {
      g.beginPath();
      for (let t = 0; t <= 20; t++) g.lineTo(...to(a + Math.sin(t * .62) * .017, 366 + t * 6.4));
      g.stroke();
    } else {
      polygon(g, [to(a - .03, 366), to(a, i % 4 ? 520 : 590), to(a + .03, 366)]);
      g.fill();
    }
  });
  g.globalAlpha = 1;
  disc(g, 0, 0, 360, '#0f0b34');
  for (const [r, wide] of [[358, 4], [350, 1.2], [292, 2.6], [284, 1]]) ring(g, 0, 0, r, wide, gold);
  g.lineWidth = 1.3;
  g.beginPath();
  round(180, (a, i) => {
    g.moveTo(...to(a, 350));
    g.lineTo(...to(a, i % 15 ? 344 : 336));
  });
  g.stroke();
  round(16, (a, i) => at(g, ...to(a, 314), () => moon(g, i / 16, gold)), -TURN / 4);

  g.save();
  g.beginPath();
  g.arc(0, 0, 283, 0, TURN);
  g.clip();
  g.fillStyle = radial(g, 0, -40, 0, 330, [0, '#e9b45c'], [.3, '#b2487a'], [.62, '#4a2380'], [1, '#150f44']);
  g.fillRect(-290, -290, 580, 580);
  g.globalAlpha = .3;
  g.fillStyle = '#ffe49a';
  round(36, (a) => {
    polygon(g, [[0, 0], to(a - .03, 400), to(a + .03, 400)]);
    g.fill();
  });
  g.restore();
}

/** the moon as it is when so much of its month is over, 0 to 1; full at 0 */
function moon(g: Pen, month: number, gold: CanvasGradient): void {
  const bulge = Math.cos(month * TURN), waning = month < .5;
  disc(g, 0, 0, 15, '#1d1650');
  ring(g, 0, 0, 15, 1.6, gold);
  g.beginPath();
  g.arc(0, 0, 14, -TURN / 4, TURN / 4, !waning);
  g.ellipse(0, 0, 14 * Math.abs(bulge), 14, 0, TURN / 4, -TURN / 4, bulge > 0 !== waning);
  g.closePath();
  g.fillStyle = '#fbe7ad';
  g.fill();
}

/** eight stars that make a keep: `[x, y, how large]` */
const KEEP = [[0, 0, 13], [0, -70, 9], [30, -70, 7], [30, -96, 9], [58, -96, 7], [58, -70, 11], [86, -70, 7], [86, -4, 13]] as const;

function constellation(g: Pen): void {
  polygon(g, KEEP.map(([x, y]) => [x, y] as const));
  g.lineWidth = 1.4;
  g.strokeStyle = 'rgba(255,228,154,.6)';
  g.stroke();
  for (const [x, y, large] of KEEP) {
    g.fillStyle = radial(g, x, y, 0, large * 2, [0, 'rgba(255,230,150,.6)'], [1, 'rgba(255,230,150,0)']);
    g.fillRect(x - large * 2, y - large * 2, large * 4, large * 4);
    star(g, x, y, large, '#fffbe6');
  }
}

/* ---------- the land ---------- */
/** hills from the height `top` down, like the scales of a fish */
function hills(g: Pen, { w, h }: CoverView, top: number, scale: number, colour: string, edge: string, shift: number): void {
  g.strokeStyle = edge;
  for (let row = 0; top + row * scale * .62 < h + 40; row++) {
    for (let x = -scale + (row % 2) * scale; x < w + scale * 2; x += scale * 2) {
      const foot = top + Math.sin(x * .0042 + shift) * 30 + row * scale * .62 + scale;
      g.beginPath();
      g.arc(x, foot, scale, Math.PI, 0);
      g.lineTo(x + scale, foot + 60);
      g.lineTo(x - scale, foot + 60);
      g.closePath();
      g.fillStyle = colour;
      g.fill();
      for (const part of [1, .7, .4]) {
        g.beginPath();
        g.arc(x, foot, scale * part, Math.PI, 0);
        g.lineWidth = part === 1 ? 2 : 1;
        g.stroke();
      }
    }
  }
}

/** a castle at night, with its windows lit */
function sleeping(g: Pen): void {
  const { walls, holes } = castle();
  g.fillStyle = '#120c38';
  g.lineWidth = .9;
  g.strokeStyle = '#e9c46a';
  g.stroke(walls);
  g.fill(walls);
  g.fillStyle = '#ffd877';
  g.shadowColor = '#ffd877';
  g.shadowBlur = 14;
  g.fill(holes);
}
