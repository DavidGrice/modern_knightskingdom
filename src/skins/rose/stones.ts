import { chance, edges, radial, tint } from '../paint';
import type { Stones } from '../skin';

const LEAD = '#12131b';

/** Rose Window: panes set in lead, with the day behind them. */
export const stones: Stones = {
  dyes: { woodcutting: '#25a158', building: '#e6ecff', combat: '#da1f2f', farming: '#f7bd26', mining: '#9140d8', smithing: '#4a5274', fishing: '#256bea' },
  bed: LEAD,
  rim: ['#8a90a8', '#33374a', '#6a7089', '#0c0d13'],
  stone(g, s, colour, on, n) {
    g.fillStyle = radial(g, s * .42, s * .36, 0, s * .85, [0, tint(colour, .5)], [.45, tint(colour, .06)], [1, tint(colour, -.32)]);
    g.fillRect(0, 0, s, s);
    if (s > 10) {
      g.strokeStyle = 'rgba(255,255,255,.26)'; // a streak in the glass
      g.lineWidth = s * .05;
      g.beginPath();
      g.moveTo(s * (.2 + .2 * chance(n)), s * .82);
      g.lineTo(s * (.5 + .25 * chance(n + 1)), s * .18);
      g.stroke();
    }
    edges(g, s, on, Math.max(1, s * .09), LEAD, LEAD);
    if (s < 10) return;
    g.fillStyle = 'rgba(18,19,27,.42)'; // (and thin lead between panes of one plate)
    g.fillRect(s - s * .035, 0, s * .035, s);
    g.fillRect(0, s - s * .035, s, s * .035);
  },
  bare(g, s) {
    g.fillStyle = LEAD;
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#39406b';
    g.fillRect(s * .07, s * .07, s * .86, s * .86);
    g.fillStyle = 'rgba(255,255,255,.08)';
    g.fillRect(s * .07, s * .07, s * .86, s * .32);
  },
};
