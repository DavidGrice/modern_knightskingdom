import type { Built } from '@/lib/land';
import { along, builtOf, dashed, edged, filled, flood, hatched, laid, plan, roads, strewn, upon, within } from './land';
import { BEAD_MARKS, disc, emblem, hoop, letters, polygon, rays, ring } from './paint';
import type { MapScale, MapStyle } from './skin';

type Pen = CanvasRenderingContext2D;

/** a height line stands for so many metres */
const RISE = 8;

/** A map for whoever asked for stronger contrast: a style's own ink on its own plain page and nothing else, whatever the style.
 *  `face` is the typeface of its letters, as the canvas names it with their size left out: `700 $ Signika`. */
export function plainMap(ink: string, page: string, face: string): MapStyle {
  const lozenge = (g: Pen, r: number, colour: string) => { polygon(g, [[0, -r], [r, 0], [0, r], [-r, 0]]); g.fillStyle = colour; g.fill(); };
  const square = (g: Pen, half: number, colour: string) => { g.fillStyle = colour; g.fillRect(-half, -half, 2 * half, 2 * half); };
  /** a disc with a line round it */
  const coin = (g: Pen, r: number, colour: string, line: string) => { disc(g, 0, 0, r + 1.5, page); disc(g, 0, 0, r, line); disc(g, 0, 0, r - 1.2, colour); };

  const outlined = (g: Pen, things: readonly Built[], wide: number, more = 0) => {
    filled(g, plan(things, more + wide), ink);
    filled(g, plan(things, more), page);
  };

  return {
    land(g, piece, scale: MapScale) {
      const { box, trees } = piece, { thin } = scale;
      const lines = (every: number, wide: number, angle = 0) => { hatched(g, box, every, angle); g.strokeStyle = ink; g.lineWidth = wide; g.stroke(); };
      flood(g, box, page);
      g.lineCap = g.lineJoin = 'round';
      const rocks: Path2D[] = [];
      /** (not before all of the ground is laid: whatever lies beside a rock covers half of its line) */
      const outlineRocks = () => { for (const edge of rocks.splice(0)) edged(g, edge, ink, 1.6 * thin); };
      for (const [kind, shape, edge, over] of laid(piece, scale)) {
        if (over) outlineRocks();
        filled(g, shape, kind === 'none' || kind === 'wall' || kind === 'hedge' ? ink : page, thin / 2);
        if (kind === 'water' || kind === 'lava') {
          within(g, shape, () => { lines(5 * thin, thin); if (kind === 'lava') lines(5 * thin, thin, Math.PI / 2); });
          edged(g, edge, ink, 2 * thin);
        }
        if (kind === 'rock' || kind === 'ochre') {
          within(g, shape, () => { g.fillStyle = ink; strewn(box, 14 * thin, 0, (x, z) => g.fillRect(x, z, 1.6 * thin, 1.6 * thin)); });
          rocks.push(edge);
        }
        if (kind === 'floor') edged(g, edge, ink, thin);
      }
      outlineRocks();
      g.strokeStyle = ink;
      g.lineWidth = 0.8 * thin;
      for (const { points, closed } of piece.heightLines(RISE)) {
        along(g, points);
        if (closed) g.closePath();
        g.stroke();
      }
      dashed(g, plan(builtOf(piece, 'pen')), ink, 1.2 * thin, 3 * thin, 3 * thin);
      const fields = plan(builtOf(piece, 'field'));
      within(g, fields, () => { flood(g, box, page); lines(3 * thin, 0.8 * thin); });
      edged(g, fields, ink, 1.5 * thin);
      roads(g, piece, ink, 3 * thin);
      roads(g, piece, page);
      for (const { x, z, r } of trees) { disc(g, x, z, r, ink); disc(g, x, z, Math.max(0, r - 1.4 * thin), page); }
      outlined(g, builtOf(piece, 'bridge', 'dock'), 1.5 * thin);
      dashed(g, plan(builtOf(piece, 'site')), ink, 1.6 * thin, 3 * thin, 2 * thin);
      filled(g, plan(builtOf(piece, 'fence'), 0.6 * thin), ink);
      outlined(g, builtOf(piece, 'house', 'tent'), 1.6 * thin);
      outlined(g, builtOf(piece, 'engine'), 2.6 * thin);
      filled(g, plan(builtOf(piece, 'wall', 'brick'), 1.5 * thin), ink);
      outlined(g, builtOf(piece, 'gate'), 1.6 * thin, thin);
      for (const { x, z, halfX, halfZ } of builtOf(piece, 'tower')) { const r = Math.max(halfX, halfZ) + 1.6 * thin; disc(g, x, z, r, ink); disc(g, x, z, r * 0.4, page); }
      for (const b of builtOf(piece, 'keep')) {
        upon(g, b, (long, wide) => {
          g.fillStyle = ink;
          g.fillRect(-long, -wide, 2 * long, 2 * wide);
          g.fillStyle = page;
          g.fillRect(-long * 0.5, -wide * 0.5, long, wide);
        });
      }
    },

    signs: {
      folk: (g) => coin(g, 4, page, ink),
      ally: (g) => { square(g, 5, page); square(g, 3.6, ink); },
      foe: (g) => { lozenge(g, 8, page); lozenge(g, 6.4, ink); lozenge(g, 2.2, page); },
      goal: (g) => { ring(g, 0, 0, 7.4, 5, page); ring(g, 0, 0, 7.4, 2.2, ink); disc(g, 0, 0, 2, ink); },
      you(g) {
        const arrow = (r: number, colour: string) => { polygon(g, [[0, -1.25 * r], [0.75 * r, 0.8 * r], [0, 0.35 * r], [-0.75 * r, 0.8 * r]]); g.fillStyle = g.strokeStyle = colour; g.fill(); };
        arrow(8.5, page);
        g.lineJoin = 'round';
        g.lineWidth = 5;
        g.stroke();
        arrow(8.5, ink);
      },
    },
    pin(g, mark, hostile) {
      coin(g, 8, hostile ? ink : page, ink);
      emblem(g, mark, 0, 0, 10, hostile ? page : ink);
    },
    find(g, mark) {
      emblem(g, mark, 0, 0, 9, page, 8);
      emblem(g, mark, 0, 0, 9, ink);
    },
    marked: (g, strength) => ring(g, 0, 0, 9.5, 1 + 1.5 * strength, ink),

    dial(g) {
      hoop(g, 0, 0, 134, 100, page);
      ring(g, 0, 0, 133, 2, ink);
      ring(g, 0, 0, 101, 2, ink);
      g.strokeStyle = ink;
      g.lineWidth = 2;
      rays(g, 24, 102, 108, (i) => i % 6 === 0);
      g.stroke();
    },
    letter: (g, wind) => letters(g, wind, 0, 1, face.replace('$', '19px'), ink),
    light(g, night) {
      coin(g, 7, night ? ink : page, ink);
      if (night) { disc(g, 2.4, -1.4, 5, page); return; }
      g.strokeStyle = ink;
      g.lineWidth = 1.8;
      rays(g, 8, 9.5, 13);
      g.stroke();
    },
    bead(g, what) {
      const mark = BEAD_MARKS[what];
      if (!mark) { lozenge(g, 9, page); lozenge(g, 7.4, ink); lozenge(g, 2.6, page); return; }
      coin(g, 9, page, ink);
      emblem(g, mark, 0, 0, 11, ink);
    },
  };
}
