import { at, conic, disc, hoop, linear, radial, ring, round, TURN, type Stop } from '../paint';
import type { CoverView } from '../skin';

type Pen = CanvasRenderingContext2D;

const BRASS: Stop[] = [
  [0, '#fff3c4'], [.09, '#b8822f'], [.2, '#6b4312'], [.31, '#f3d489'], [.42, '#9a6a22'], [.53, '#fff0bc'],
  [.64, '#a87528'], [.76, '#5e3a0e'], [.88, '#e9c46f'], [1, '#fff3c4'],
];
const STUD: Stop[] = [[0, '#fffbe2'], [.35, '#eac068'], [1, '#7a5014']];

/** Guild Leather: the lid of a master's ledger, stitched, tooled and shod with brass. (The hide itself is the door's ground,
 *  in skin.css: here is what was done to it.) */
export function cover(g: Pen, { w, h, cx, cy, page }: CoverView): void {
  g.fillStyle = radial(g, w * .51, h * .42, 200, Math.sqrt(w * w + h * h) * .572, [0, 'rgba(255,190,120,.16)'], [.5, 'rgba(0,0,0,0)'], [1, 'rgba(16,5,0,.78)']);
  g.fillRect(0, 0, w, h);
  seam(g, 34, 34, w - 68, h - 68);
  pressed(g, 1.8, (colour) => {
    g.strokeStyle = colour;
    g.lineWidth = 4;
    g.strokeRect(62, 62, w - 124, h - 124);
    g.lineWidth = 1.8;
    g.strokeRect(72, 72, w - 144, h - 144);
  });
  const middle = cy + 10;
  round(16, (angle) => at(g, cx, middle, () => pressed(g, 2.4, (colour) => leaf(g, colour)), { angle }));
  medallion(g, cx, middle);
  const size = page ? 1 : .5; // (on a small screen they would reach into the words)
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) {
    g.save();
    g.translate(x, y);
    g.scale(sx * size, sy * size);
    corner(g);
    g.restore();
  }
}

/** `draw`, as a warm iron leaves it in the hide: a dark edge above, a light one below, `deep` units apart */
function pressed(g: Pen, deep: number, draw: (colour: string) => void): void {
  g.save();
  g.translate(-deep * .5, -deep * .6);
  draw('rgba(20,6,0,.72)');
  g.translate(deep * 1.2, deep * 1.5);
  draw('rgba(255,214,160,.34)');
  g.restore();
  draw('rgba(40,16,4,.42)');
}

/** a row of stitches in its groove */
function seam(g: Pen, x: number, y: number, wide: number, high: number): void {
  const line = (colour: string, thick: number, down = 0) => {
    g.beginPath();
    g.roundRect(x, y + down, wide, high, 26);
    g.lineWidth = thick;
    g.strokeStyle = colour;
    g.stroke();
  };
  pressed(g, 2, (colour) => line(colour, 7));
  g.save();
  g.setLineDash([17, 9]);
  g.lineCap = 'round';
  line('rgba(20,6,0,.8)', 6, 2.6);
  line('#e6c78c', 4.6);
  line('rgba(255,248,224,.8)', 1.5, -1);
  g.restore();
}

/** one of the tooled leaves round the medallion, and the tendrils beside it, above its middle */
function leaf(g: Pen, colour: string): void {
  g.fillStyle = g.strokeStyle = colour;
  g.beginPath();
  g.moveTo(0, -366);
  g.bezierCurveTo(-46, -392, -40, -432, 0, -462);
  g.bezierCurveTo(40, -432, 46, -392, 0, -366);
  g.fill();
  g.lineWidth = 2.2;
  g.beginPath();
  for (const side of [-1, 1]) {
    g.moveTo(68 * side, -372);
    g.quadraticCurveTo(50 * side, -440, 88 * side, -444);
  }
  g.stroke();
}

function medallion(g: Pen, x: number, y: number): void {
  g.save();
  g.shadowColor = 'rgba(10,3,0,.9)';
  g.shadowBlur = 34;
  g.shadowOffsetY = 16;
  hoop(g, x, y, 350, 298, conic(g, x, y, .5, ...BRASS));
  g.restore();
  ring(g, x, y, 349, 2, 'rgba(255,248,214,.85)');
  ring(g, x, y, 338, 1.5, 'rgba(60,34,6,.8)');
  ring(g, x, y, 310, 1.5, 'rgba(60,34,6,.8)');
  ring(g, x, y, 299, 3, '#3a2006');
  round(20, (a) => {
    const px = x + Math.cos(a) * 324, py = y + Math.sin(a) * 324;
    disc(g, px + 1.5, py + 3, 11, 'rgba(40,20,0,.7)');
    disc(g, px, py, 10, radial(g, px - 3, py - 4, 0, 13, ...STUD));
  });

  // the hide within it, darker to the edge and tooled with a net of lines
  g.save();
  g.beginPath();
  g.arc(x, y, 298, 0, TURN);
  g.clip();
  g.fillStyle = radial(g, x, y - 40, 40, 300, [0, 'rgba(255,196,120,.22)'], [.6, 'rgba(60,20,4,.25)'], [1, 'rgba(16,5,0,.8)']);
  g.fillRect(x - 300, y - 300, 600, 600);
  pressed(g, 1.8, (colour) => {
    g.lineWidth = 2;
    g.strokeStyle = colour;
    g.beginPath();
    for (let i = -13; i <= 13; i++) {
      g.moveTo(x + i * 44 - 300, y - 300);
      g.lineTo(x + i * 44 + 300, y + 300);
      g.moveTo(x + i * 44 + 300, y - 300);
      g.lineTo(x + i * 44 - 300, y + 300);
    }
    g.stroke();
  });
  g.restore();
}

/** the brass at a corner of the lid: this one is the upper left's */
function corner(g: Pen): void {
  g.save();
  g.shadowColor = 'rgba(10,3,0,.9)';
  g.shadowBlur = 16;
  g.beginPath();
  g.moveTo(-6, -6);
  g.lineTo(178, -6);
  g.quadraticCurveTo(170, 26, 132, 30);
  g.quadraticCurveTo(88, 34, 88, 60);
  g.quadraticCurveTo(88, 88, 60, 88);
  g.quadraticCurveTo(34, 88, 30, 132);
  g.quadraticCurveTo(26, 170, -6, 178);
  g.closePath();
  g.fillStyle = linear(g, 0, 0, 130, 130, [0, '#8a5c1c'], [.25, '#f6dc96'], [.5, '#b17a2a'], [.8, '#fff0bc'], [1, '#7a5014']);
  g.fill();
  g.restore();
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(255,248,214,.8)';
  g.stroke();
  g.strokeStyle = 'rgba(80,46,8,.75)';
  g.beginPath();
  g.moveTo(8, 150);
  g.quadraticCurveTo(14, 74, 56, 70);
  g.quadraticCurveTo(70, 68, 70, 56);
  g.quadraticCurveTo(74, 14, 150, 8);
  g.stroke();
  disc(g, 36, 36, 9, radial(g, 33, 33, 0, 11, ...STUD));
  disc(g, 120, 14, 6, '#ffeeb4');
  disc(g, 14, 120, 6, '#ffeeb4');
}
