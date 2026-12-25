import { mulberry32 } from '@/lib/rng';
import { at, castle, disc, linear, radial, ring, round, TURN } from '../paint';
import type { CoverView } from '../skin';

type Pen = CanvasRenderingContext2D;

/** Aero Glass Realm: a bright day over green hills, a castle of light on them, and a great bubble for the knight. */
export function cover(g: Pen, view: CoverView): void {
  const { w, h, cx, cy } = view;
  const dice = mulberry32(12);
  g.fillStyle = linear(g, 0, 0, 0, h * .711, [0, '#0a6fc4'], [.45, '#3fb2ec'], [1, '#d9f6ff']);
  g.fillRect(0, 0, w, h);
  lightsInTheSky(g, w, h);
  for (const [x, y, size] of [[.45, .278, 1.2], [.188, .1, 1], [.938, .333, 1.3], [.613, .522, 1], [.888, .567, 1.2]]) {
    cloud(g, x * w, y * h, size, dice);
  }

  hill(g, view, .667, 34, .0052, 1, '#a9e4b6', '#58b86a');
  at(g, Math.max(cx - 390, 165), h * .696, () => {
    const { walls, holes } = castle();
    g.fillStyle = linear(g, 0, -90, 0, 0, [0, 'rgba(255,255,255,.92)'], [.5, 'rgba(190,236,255,.75)'], [1, 'rgba(140,220,200,.55)']);
    g.shadowColor = 'rgba(255,255,255,.9)';
    g.shadowBlur = 26;
    g.fill(walls);
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(20,120,170,.5)';
    g.fill(holes);
  }, { times: 2.9 });
  hill(g, view, .742, 44, .004, 3.4, '#b9ec5c', '#4aa52e');
  hill(g, view, .856, 46, .0032, .2, '#a4e23c', '#2f8a24');
  g.fillStyle = linear(g, 0, h - 120, 0, h, [0, 'rgba(20,90,20,0)'], [1, 'rgba(10,70,30,.6)']);
  g.fillRect(0, h - 140, w, 140);
  grass(g, view, dice);

  bubble(g, cx, cy + 26);
  for (let i = 0; i < 26; i++) {
    droplet(g, cx - 590 + dice() * 1000, h * (.067 + dice() * .778), 5 + dice() * dice() * 44);
  }
  sun(g, view, cx + 280, Math.max(cy - 290, 60));
}

/** pale green and blue bands, as of a northern light by day */
function lightsInTheSky(g: Pen, w: number, h: number): void {
  g.save();
  g.globalCompositeOperation = 'screen';
  for (const [y, colour, swing] of [[150, '120,255,190', 90], [220, '110,220,255', 120], [90, '200,255,160', 60]] as const) {
    g.strokeStyle = `rgba(${colour},.055)`;
    for (let n = 0; n < 7; n++) {
      g.beginPath();
      for (let x = -20; x <= w + 20; x += 20) {
        g.lineTo(x, (y * h) / 900 + n * 9 + Math.sin(x * .004 + n * .12 + y) * swing + Math.sin(x * .011 + n * .2) * 24);
      }
      g.lineWidth = 34 - n * 3;
      g.stroke();
    }
  }
  g.restore();
}

function cloud(g: Pen, x: number, y: number, size: number, dice: () => number): void {
  for (let i = 0; i < 16; i++) {
    const px = x + (dice() - .5) * 230 * size, py = y - dice() * 36 * size, r = (22 + dice() * 46) * size;
    g.fillStyle = radial(g, px, py, 0, r, [0, 'rgba(255,255,255,.55)'], [.6, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']);
    g.fillRect(px - r, py - r, r * 2, r * 2);
  }
}

/** a rolling ridge about `at` of the way down, and all that is below it */
function hill(g: Pen, { w, h }: CoverView, down: number, high: number, wide: number, shift: number, light: string, deep: string): void {
  const y = down * h;
  g.beginPath();
  g.moveTo(-10, h + 10);
  for (let x = -10; x <= w + 10; x += 10) {
    g.lineTo(x, y + Math.sin(x * wide + shift) * high + Math.sin(x * wide * 2.3 + shift * 2) * high * .3);
  }
  g.lineTo(w + 10, h + 10);
  g.closePath();
  g.fillStyle = linear(g, 0, y - high, 0, y + 260, [0, light], [1, deep]);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(255,255,220,.5)';
  g.stroke();
}

function grass(g: Pen, { w, h }: CoverView, dice: () => number): void {
  g.lineCap = 'round';
  for (let i = 0; i < w * .5625; i++) {
    const x = dice() * w, y = h - 100 + dice() * 100, long = 14 + dice() * 34;
    g.lineWidth = 1 + dice() * 1.6;
    g.strokeStyle = `rgba(${(170 + dice() * 70) | 0},${(230 + dice() * 25) | 0},${(70 + dice() * 60) | 0},${.12 + dice() * .4})`;
    g.beginPath();
    g.moveTo(x, y + long);
    g.quadraticCurveTo(x, y, x + (dice() - .5) * 22, y - long * .4);
    g.stroke();
  }
}

/** the colours that run round the skin of the great bubble */
const FILM = ['255,120,200,.35', '255,220,120,.35', '120,255,190,.4', '110,200,255,.4', '190,150,255,.35', '255,170,120,.3'];

function bubble(g: Pen, x: number, y: number): void {
  const r = 350;
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, TURN);
  g.clip();
  g.fillStyle = radial(g, x, y, r * .2, r,
    [0, 'rgba(255,255,255,.05)'], [.7, 'rgba(200,240,255,.14)'], [.9, 'rgba(255,255,255,.42)'], [1, 'rgba(255,255,255,.9)']);
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.fillStyle = linear(g, 0, y - r, 0, y, [0, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,.04)']);
  g.beginPath();
  g.ellipse(x, y - r * .52, r * .8, r * .42, 0, 0, TURN);
  g.fill();
  g.globalCompositeOperation = 'screen';
  g.lineWidth = 26;
  round(FILM.length, (a, i) => {
    g.beginPath();
    g.arc(x, y, r - 16, a, a + .9);
    g.strokeStyle = `rgba(${FILM[i]})`;
    g.stroke();
  }, .4);
  g.restore();
  ring(g, x, y, r, 2.5, 'rgba(255,255,255,.95)');
}

function droplet(g: Pen, x: number, y: number, r: number): void {
  disc(g, x, y, r, radial(g, x - r * .2, y - r * .3, 0, r,
    [0, 'rgba(255,255,255,.1)'], [.75, 'rgba(220,248,255,.22)'], [1, 'rgba(255,255,255,.75)']));
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.beginPath();
  g.ellipse(x - r * .38, y - r * .46, r * .24, r * .14, -.6, 0, TURN);
  g.fill();
}

/** the sun, and what it does in the lens: `[how far along to the lower left, how large, colour]` */
const FLARES = [[.3, 26, '255,220,140'], [.52, 60, '140,255,200'], [.74, 20, '160,220,255'], [.98, 90, '255,190,230'], [1.3, 44, '180,255,170']] as const;

function sun(g: Pen, { w, h }: CoverView, x: number, y: number): void {
  g.save();
  g.globalCompositeOperation = 'screen';
  g.fillStyle = radial(g, x, y, 0, 620,
    [0, '#fff'], [.05, 'rgba(255,253,225,.95)'], [.16, 'rgba(255,240,180,.42)'], [1, 'rgba(255,255,255,0)']);
  g.fillRect(0, 0, w, h);
  for (const [far, r, colour] of FLARES) {
    const px = x - 1050 * far, py = y + 670 * far;
    g.fillStyle = radial(g, px, py, 0, r, [0, `rgba(${colour},.06)`], [.85, `rgba(${colour},.24)`], [1, `rgba(${colour},0)`]);
    g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  g.restore();
}
