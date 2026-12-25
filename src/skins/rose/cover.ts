import { mulberry32 } from '@/lib/rng';
import { at, conic, disc, hoop, linear, radial, ring, round, TURN } from '../paint';
import type { CoverView } from '../skin';

type Pen = CanvasRenderingContext2D;
type Dice = () => number;

/** Rose Window: a dark wall, and in it a great round window with the sun behind it, which throws its colours on the floor. */
export function cover(g: Pen, view: CoverView): void {
  const dice = mulberry32(17);
  wall(g, view, dice);
  at(g, view.cx, view.cy, () => window(g, dice), { times: view.page ? 1 : .875 }); // (its rim reaches further out than an emblem's)
  thrown(g, view, dice);
}

function wall(g: Pen, { w, h }: CoverView, dice: Dice): void {
  g.fillStyle = linear(g, 0, 0, 0, h, [0, '#07070f'], [.6, '#0e0d1c'], [1, '#05050b']);
  g.fillRect(0, 0, w, h);
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(0,0,0,.6)';
  for (let j = 0; j * 56 < h; j++) {
    for (let i = -1; i * 128 < w; i++) {
      const x = i * 128 + (j % 2) * 64, y = j * 56;
      g.fillStyle = `rgba(150,150,200,${.02 + dice() * .035})`;
      g.fillRect(x + 2, y + 2, 124, 52);
      g.strokeRect(x, y, 128, 56);
      g.fillStyle = 'rgba(210,210,255,.05)';
      g.fillRect(x + 2, y + 2, 124, 1.5);
    }
  }
}

/* ---------- the window: its nought is its middle ---------- */
/** each colour of glass: where the light is behind it, by itself, and at the leads */
const GLASS = {
  ruby: ['#ff6a5e', '#c2122c', '#5c0418'], cobalt: ['#8fb6ff', '#2453d8', '#0a1c6c'], amber: ['#fff3a8', '#ffb01e', '#a85c04'],
  emerald: ['#8ff0b4', '#129a58', '#04452a'], amethyst: ['#d9a8ff', '#7a35c8', '#2e0c60'], pearl: ['#ffffff', '#ffe9b8', '#d8a858'],
} as const;
type Glass = keyof typeof GLASS;

const to = (angle: number, far: number) => [Math.cos(angle) * far, Math.sin(angle) * far] as const;

/** a piece of a ring between two angles */
function wedge(from: number, until: number, inner: number, outer: number): Path2D {
  const p = new Path2D();
  p.arc(0, 0, outer, from, until);
  p.arc(0, 0, inner, until, from, true);
  p.closePath();
  return p;
}

/** a petal that points outwards */
function petal(angle: number): Path2D {
  const p = new Path2D(), foot = to(angle, 128);
  p.moveTo(...foot);
  p.quadraticCurveTo(...to(angle - .23, 186), ...to(angle - .19, 236));
  p.quadraticCurveTo(...to(angle - .15, 292), ...to(angle, 312));
  p.quadraticCurveTo(...to(angle + .15, 292), ...to(angle + .19, 236));
  p.quadraticCurveTo(...to(angle + .23, 186), ...foot);
  p.closePath();
  return p;
}

function window(g: Pen, dice: Dice): void {
  /** a pane in its leads, brightest at `x, y`, and with streaks in the glass */
  const pane = (shape: Path2D, glass: Glass, [x, y]: readonly [number, number], wide: number) => {
    const [lit, self, deep] = GLASS[glass];
    g.fillStyle = radial(g, x, y, 0, wide, [0, lit], [.42, self], [1, deep]);
    g.fill(shape);
    g.save();
    g.clip(shape);
    g.globalAlpha = .22;
    for (let i = 0; i < 5; i++) {
      g.fillStyle = dice() < .6 ? '#fff' : '#000';
      g.beginPath();
      g.ellipse(x + (dice() - .5) * wide * 1.6, y + (dice() - .5) * wide * 1.6, wide * .6, wide * .05, dice() * 3, 0, TURN);
      g.fill();
    }
    g.restore();
    g.lineWidth = 7;
    g.strokeStyle = '#08080e';
    g.stroke(shape);
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(170,175,200,.35)';
    g.stroke(shape);
  };
  const jewel = (angle: number, far: number, r: number, glass: Glass) => {
    const p = new Path2D(), middle = to(angle, far);
    p.arc(...middle, r, 0, TURN);
    pane(p, glass, middle, r);
  };

  g.save();
  g.shadowColor = 'rgba(255,190,90,.65)';
  g.shadowBlur = 110;
  disc(g, 0, 0, 372, '#120f20');
  g.restore();

  round(24, (a, i) => pane(wedge(a, a + TURN / 24, 318, 372), (['ruby', 'cobalt', 'amber', 'cobalt'] as const)[i % 4], to(a + TURN / 48, 346), 46));
  round(24, (a) => jewel(a, 346, 13, 'pearl'), TURN / 48);
  round(12, (a, i) => pane(wedge(a, a + TURN / 12, 118, 318), i % 2 ? 'amethyst' : 'emerald', to(a + TURN / 24, 260), 120));
  round(12, (a, i) => {
    pane(petal(a), (['cobalt', 'ruby', 'cobalt', 'amber'] as const)[i % 4], to(a, 230), 84);
    jewel(a, 246, 19, i % 2 ? 'pearl' : 'amber');
  }, TURN / 24);
  round(8, (a, i) => pane(wedge(a, a + TURN / 8, 58, 118), i % 2 ? 'ruby' : 'amber', to(a + TURN / 16, 90), 46));
  jewel(0, 0, 58, 'pearl');

  hoop(g, 0, 0, 402, 374, conic(g, 0, 0, 0, [0, '#4a4a5c'], [.2, '#17171f'], [.45, '#5e5e74'], [.7, '#15151d'], [1, '#4a4a5c']));
  ring(g, 0, 0, 401, 2, 'rgba(210,214,240,.35)');
  round(24, (a) => {
    const [x, y] = to(a, 388);
    disc(g, x, y, 5.5, '#0b0b12');
    disc(g, x - 1, y - 1.5, 3.6, '#8a8aa2');
  });
}

/* ---------- the light that comes through it ---------- */
const BEAMS = ['255,80,70', '70,120,255', '255,190,70', '60,220,130', '170,90,255', '255,235,180'];

/** beams down to the floor at the left, dust in them, and pools of colour where they fall */
function thrown(g: Pen, { w, h, cx, cy, page }: CoverView, dice: Dice): void {
  const from = page ? cx - 1110 : 0, step = page ? 72 : w / 13;
  g.save();
  g.globalCompositeOperation = 'screen';
  for (let i = 0; i < 13; i++) {
    const [dx, dy] = to(.7 + i * .39, 60 + (i % 3) * 90), x = cx + dx, y = cy + dy;
    const foot = from + i * step, wide = 60 + dice() * 60, colour = BEAMS[i % 6];
    g.beginPath();
    g.moveTo(x - 24, y - 16);
    g.lineTo(x + 24, y + 16);
    g.lineTo(foot + wide, h + 20);
    g.lineTo(foot - wide, h + 20);
    g.closePath();
    g.fillStyle = linear(g, x, y, foot, h, [0, `rgba(${colour},.26)`], [.6, `rgba(${colour},.09)`], [1, `rgba(${colour},.03)`]);
    g.fill();
  }
  for (let i = 0; i < 230; i++) {
    const down = dice(), x = cx - down * 900 + (dice() - .5) * 500, y = cy + down * 420 + (dice() - .5) * 420;
    disc(g, x, y, .6 + dice() * 1.9, `rgba(255,236,190,${.1 + dice() * .5})`);
  }
  for (let i = 0; i < 15; i++) {
    const x = page ? cx - 1090 + i * 62 + dice() * 20 : (i / 14) * w, y = h - 32 + dice() * 26, colour = BEAMS[i % 6];
    g.save();
    g.translate(x, y);
    g.scale(1, .28);
    g.fillStyle = radial(g, 0, 0, 0, 90, [0, `rgba(${colour},.42)`], [1, `rgba(${colour},0)`]);
    g.fillRect(-90, -90, 180, 180);
    g.restore();
  }
  g.restore();
}
