import { chance, disc, edges, linear, tint, within } from '../paint';
import type { Stones } from '../skin';

const BED = '#11131a';

/** Nu Metal Revival: enamel burned into dark steel, scratched by use, with a bright edge where a plate ends. */
export const stones: Stones = {
  dyes: { woodcutting: '#3f8a45', building: '#c4ccd8', combat: '#b3201b', farming: '#e09a24', mining: '#7a45a8', smithing: '#4a5160', fishing: '#2f72bd' },
  bed: BED,
  rim: ['#f2f5fa', '#6b7484', '#c5ccd8', '#2b303c'],
  stone(g, s, colour, on, n) {
    const rim = Math.max(1, s * .1), [x, y, wide, high] = within(s, on, rim);
    g.fillStyle = tint(colour, -.55);
    g.fillRect(0, 0, s, s);
    edges(g, s, on, rim, '#aeb7c6', '#3a404e');
    g.fillStyle = linear(g, 0, 0, s, s, [0, tint(colour, .22)], [.5, colour], [1, tint(colour, -.38)]);
    g.fillRect(x, y, wide, high);
    if (s < 10) return;
    g.strokeStyle = 'rgba(255,255,255,.2)';
    g.lineWidth = Math.max(.5, s * .02);
    g.beginPath(); // scratches
    for (let i = 0; i < 2; i++) {
      const at = chance(n * 3 + i) * .7;
      g.moveTo(s * (at + .1), s * (.75 - at * .4));
      g.lineTo(s * (at + .3), s * (.45 - at * .4));
    }
    g.stroke();
    edges(g, s, on, Math.max(.5, s * .025), '#050609', '#050609');
  },
  bare(g, s) {
    g.fillStyle = BED;
    g.fillRect(0, 0, s, s);
    g.fillStyle = linear(g, 0, 0, s, s, [0, '#1c202a'], [1, '#2a2f3b']);
    g.fillRect(s * .06, s * .06, s * .88, s * .88);
    disc(g, s * .5, s * .5, s * .1, '#0c0e13');
    disc(g, s * .52, s * .53, s * .06, '#4a5160');
  },
};
