import { mulberry32 } from '@/lib/rng';
import { at, conic, disc, hoop, linear, polygon, radial, ring, round, TURN, type Stop } from '../paint';
import type { CoverView } from '../skin';

type Pen = CanvasRenderingContext2D;

/** what steel looks like round a ring, and the colours it takes on when it is heated */
const STEEL: Stop[] = [
  [0, '#f2f6fc'], [.08, '#6f7b8d'], [.2, '#1b202b'], [.31, '#a9b5c6'], [.4, '#363d4b'], [.52, '#e6edf7'],
  [.6, '#5f6a7b'], [.72, '#161a24'], [.84, '#98a4b6'], [.93, '#2c3340'], [1, '#f2f6fc'],
];
const HEATED: Stop[] = [
  [0, '#f7dc8c'], [.1, '#e88a34'], [.22, '#c04a5e'], [.34, '#8c46b4'], [.5, '#2e5fb8'], [.62, '#5fa0d8'],
  [.72, '#4a50b0'], [.84, '#a04894'], [.93, '#e07a30'], [1, '#f7dc8c'],
];

/** Metalheart Forge: a furnace behind a steel ring with blades, in a wall of riveted plates. */
export function cover(g: Pen, view: CoverView): void {
  const { w, h, cx, cy, page } = view;
  const dice = mulberry32(5);
  const edge = page || cx - 490; // where the plates of the page meet the large one round the furnace

  g.fillStyle = linear(g, 0, 0, w, h, [0, '#0a0c13'], [.5, '#1a1f2b'], [1, '#0a0b10']);
  g.fillRect(0, 0, w, h);
  wall(g, view, edge, dice);

  // the glow of the furnace on the plates
  g.save();
  g.globalCompositeOperation = 'screen';
  g.fillStyle = radial(g, cx, cy + 40, 60, 760,
    [0, 'rgba(255,150,50,.75)'], [.35, 'rgba(210,70,50,.36)'], [.65, 'rgba(110,50,170,.22)'], [1, 'rgba(30,60,160,0)']);
  g.fillRect(0, 0, w, h);
  g.restore();

  round(8, (angle, i) => at(g, cx, cy, () => blade(g, i % 2 ? 505 : 585), { angle: angle + .2 }));
  rim(g, cx, cy);
  furnace(g, cx, cy);
  sparks(g, cx, cy, dice);

  // darker behind the menu and at the foot
  g.fillStyle = linear(g, 0, 0, edge + 100, 0, [0, 'rgba(5,6,10,.62)'], [1, 'rgba(5,6,10,0)']);
  g.fillRect(0, 0, w, h);
  g.fillStyle = linear(g, 0, h - 260, 0, h, [0, 'rgba(5,6,10,0)'], [1, 'rgba(5,6,10,.85)']);
  g.fillRect(0, 0, w, h);
}

function wall(g: Pen, { w, h }: CoverView, edge: number, dice: () => number): void {
  const plate = (dark: string, light: string, corners: [number, number][]) => {
    polygon(g, corners);
    const [from, , to] = corners;
    g.fillStyle = linear(g, from[0], from[1], to[0], to[1], [0, dark], [.5, light], [1, dark]);
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = '#04050a';
    g.stroke();
    g.lineWidth = 1.3;
    g.strokeStyle = 'rgba(170,185,210,.3)';
    g.stroke();
  };
  const high = h * .278, middle = h * .367, low = h * .689, foot = h * .778, out = 20;
  plate('#10141d', '#232a38', [[-out, -out], [edge + 100, -out], [edge - 20, high], [-out, middle]]);
  plate('#0d1018', '#1c2230', [[-out, middle], [edge - 20, high], [edge + 40, foot], [-out, low]]);
  plate('#0f131c', '#212735', [[-out, low], [edge + 40, foot], [edge - 40, h + 40], [-out, h + 40]]);
  plate('#0c0f17', '#1a202c', [
    [edge + 100, -out], [w + 40, -out], [w + 40, h + 40], [edge - 40, h + 40], [edge + 40, foot], [edge - 20, high],
  ]);

  // brushed along its length
  g.globalAlpha = .06;
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = dice() < .55 ? '#fff' : '#000';
    g.fillRect(dice() * (w + 300) - 200, dice() * h, 100 + dice() * 420, 1);
  }
  g.globalAlpha = 1;

  const rivets = [
    [edge - 54, 30], [edge - 30, high + 42], [edge + 8, foot - 40], [edge - 60, h - 28],
    [30, middle - 30], [30, middle + 35], [30, low - 25], [30, low + 35], [w - 40, 40], [w - 40, h - 40],
  ];
  for (const [x, y] of rivets) {
    disc(g, x + 1.5, y + 2.5, 11, '#020308');
    disc(g, x, y, 10, linear(g, x - 8, y - 9, x + 8, y + 9, [0, '#dfe6f0'], [.5, '#5d6878'], [1, '#161a24']));
    at(g, x, y, () => {
      g.fillStyle = '#10131b';
      g.beginPath();
      round(6, (a) => g.lineTo(Math.cos(a) * 4.6, Math.sin(a) * 4.6));
      g.fill();
    }, { angle: dice() * 3 });
  }
}

/** one of the blades round the rim, pointing up from its middle, `long` from there to the tip */
function blade(g: Pen, long: number): void {
  g.beginPath();
  g.moveTo(-52, -318);
  g.quadraticCurveTo(-34, -430, 74, -long);
  g.quadraticCurveTo(28, -430, 50, -318);
  g.closePath();
  g.fillStyle = linear(g, -50, -330, 60, -330, [0, '#eef3fa'], [.22, '#8894a6'], [.5, '#262c39'], [.8, '#5d6879'], [1, '#0b0e14']);
  g.shadowColor = '#000';
  g.shadowBlur = 22;
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = 1.6;
  g.strokeStyle = 'rgba(235,243,255,.65)';
  g.stroke();

  g.beginPath(); // the heat along its edge
  g.moveTo(62, -long + 34);
  g.quadraticCurveTo(30, -430, 38, -345);
  g.lineWidth = 4;
  g.strokeStyle = linear(g, 0, -long, 0, -340, [0, '#f7dc8c'], [.3, '#e07a30'], [.65, '#9a48bc'], [1, 'rgba(46,95,184,0)']);
  g.stroke();
}

function rim(g: Pen, cx: number, cy: number): void {
  g.save();
  g.shadowColor = '#000';
  g.shadowBlur = 40;
  g.shadowOffsetY = 14;
  hoop(g, cx, cy, 352, 296, conic(g, cx, cy, .4, ...STEEL));
  g.restore();
  ring(g, cx, cy, 351, 2, 'rgba(255,255,255,.6)');
  ring(g, cx, cy, 297, 4, '#05060a');
  round(24, (a) => {
    const x = cx + Math.cos(a) * 324, y = cy + Math.sin(a) * 324;
    disc(g, x + 1, y + 2, 11, '#05060a');
    disc(g, x, y, 9.5, linear(g, x - 8, y - 9, x + 8, y + 9, [0, '#f4f8ff'], [.5, '#6a7587'], [1, '#141821']));
    disc(g, x, y, 4, '#0d1017');
  });
  hoop(g, cx, cy, 294, 236, conic(g, cx, cy, -1.9, ...HEATED));
  hoop(g, cx, cy, 294, 236, radial(g, cx, cy, 236, 294, // (round like a pipe)
    [0, 'rgba(0,0,0,.8)'], [.22, 'rgba(0,0,0,.05)'], [.45, 'rgba(255,255,255,.4)'], [.7, 'rgba(0,0,0,.12)'], [1, 'rgba(0,0,0,.8)']));
}

/** the fire, behind a shutter of forty leaves */
function furnace(g: Pen, cx: number, cy: number): void {
  disc(g, cx, cy, 236, radial(g, cx, cy, 0, 236, [0, '#fff6d0'], [.2, '#ffc258'], [.46, '#ee6420'], [.72, '#7a1c34'], [1, '#16070f']));
  round(40, (angle) => at(g, cx, cy, () => {
    g.beginPath();
    g.moveTo(-3, -236);
    g.quadraticCurveTo(22, -180, 2, -112);
    g.lineTo(9, -112);
    g.quadraticCurveTo(40, -180, 19, -235);
    g.closePath();
    g.fillStyle = linear(g, 0, -236, 0, -112, [0, '#3a4252'], [.6, '#151922'], [1, '#2a1712']);
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = linear(g, 0, -236, 0, -112, [0, 'rgba(210,222,240,.8)'], [.6, 'rgba(255,170,90,.5)'], [1, 'rgba(255,220,140,.95)']);
    g.stroke();
  }, { angle }));
}

function sparks(g: Pen, cx: number, cy: number, dice: () => number): void {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 150; i++) {
    const a = dice() * TURN, far = 110 + dice() * dice() * 640, long = 4 + dice() * 13;
    const x = cx + Math.cos(a) * far * 1.1, y = cy + 60 + Math.sin(a) * far * .8 - far * .2;
    g.lineWidth = .8 + dice() * 1.8;
    g.strokeStyle = `rgba(255,${Math.floor(150 + dice() * 90)},${Math.floor(50 + dice() * 60)},${.25 + dice() * .7})`;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * long * .7 + 2, y - long);
    g.stroke();
  }
  g.restore();
}
