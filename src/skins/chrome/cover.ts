import { at, linear, radial, ring, TURN } from '../paint';
import type { CoverView } from '../skin';
import { liquidMetal, REACH } from './metal';

type Pen = CanvasRenderingContext2D;

/** Millennium Chrome: a ring of liquid metal and its drops over the clean pale screen of the year 2000. */
export function cover(g: Pen, { w, h, cx, cy, page }: CoverView): void {
  g.fillStyle = linear(g, 0, 0, w, h, [0, '#f6fafc'], [.5, '#cfe1e9'], [1, '#a9c4d0']);
  g.fillRect(0, 0, w, h);
  g.fillStyle = radial(g, cx, cy, 0, 700, [0, '#ffffff'], [.4, 'rgba(220,240,248,.8)'], [1, 'rgba(180,210,222,0)']);
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(16,33,42,.16)';
  g.beginPath();
  for (let y = 24; y < h; y += 24) {
    for (let x = 24; x < w; x += 24) {
      g.moveTo(x + 1.3, y);
      g.arc(x, y, 1.3, 0, TURN);
    }
  }
  g.fill();
  at(g, cx, cy, () => {
    if (page) instrument(g); // (elsewhere the name of the game would stand on it)
    g.shadowColor = 'rgba(12,40,56,.5)';
    g.shadowBlur = 40;
    g.shadowOffsetY = 26;
    g.drawImage(liquidMetal(), REACH.left, REACH.top);
  });
  for (const [x, y, size] of [[-266, -186, 60], [248, -186, 80], [302, 148, 60]]) glint(g, cx + x, cy + y, size);
}

/** arcs and crosses of a measuring instrument round the ring, in two loud colours */
function instrument(g: Pen): void {
  const arc = (r: number, from: number, to: number) => {
    g.beginPath();
    g.arc(0, 0, r, from, to);
    g.stroke();
  };
  g.lineWidth = 2;
  g.strokeStyle = 'rgba(16,33,42,.28)';
  arc(430, -.6, 1.9);
  arc(452, -.6, 1.9);
  arc(520, 2.2, 3.7);
  g.lineWidth = 26;
  g.lineCap = 'round';
  g.strokeStyle = '#ff7a12';
  arc(486, -1.2, -.72);
  g.strokeStyle = '#b6f02c';
  arc(486, -.62, -.32);
  g.lineCap = 'butt';
  g.lineWidth = 3;
  g.strokeStyle = '#10212a';
  for (const [x, y] of [[-460, -316], [-402, -316], [370, 240], [-460, 408], [330, -304]]) {
    g.beginPath();
    g.moveTo(x - 11, y);
    g.lineTo(x + 11, y);
    g.moveTo(x, y - 11);
    g.lineTo(x, y + 11);
    g.stroke();
  }
}

function glint(g: Pen, x: number, y: number, size: number): void {
  g.save();
  g.globalCompositeOperation = 'screen';
  g.fillStyle = radial(g, x, y, 0, size, [0, 'rgba(255,255,255,.95)'], [.12, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']);
  g.fillRect(x - size, y - size, size * 2, size * 2);
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.beginPath();
  g.ellipse(x, y, size * 1.1, 1.7, 0, 0, TURN);
  g.ellipse(x, y, 1.7, size * 1.1, 0, 0, TURN);
  g.fill();
  g.restore();
  ring(g, x, y, 1, 1, '#fff');
}
