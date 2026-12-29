import { disc, edges, linear, tint } from '../paint';
import type { Stones } from '../skin';

const INK = '#2a1a0c', GOLD = '#e3b437', BED = '#e6d5a8';

/** Illuminated Vellum: painted with a small brush between lines of ink, and gold leaf where gold is meant. */
export const stones: Stones = {
  dyes: { woodcutting: '#3a7a44', building: '#dce3e8', combat: '#c2331f', farming: GOLD, mining: '#7d3f86', smithing: '#352b26', fishing: '#2b5da6' },
  bed: BED,
  rim: ['#fff2b8', '#d9a730', '#f6dc86', '#94650f'],
  stone(g, s, colour, on, n) {
    g.fillStyle = colour === GOLD ? linear(g, 0, 0, s, s, [0, '#fff0b0'], [.35, GOLD], [.55, '#f8df90'], [1, '#b98519']) : tint(colour, n % 2 ? .04 : -.03);
    g.fillRect(0, 0, s, s);
    if (s > 12) {
      g.strokeStyle = colour === GOLD ? 'rgba(90,55,5,.5)' : tint(colour, .5);
      g.lineWidth = Math.max(.6, s * .035);
      g.beginPath(); // a white line, as the scribes set on every colour
      g.arc(s * .5, s * .5, s * .2, 0, 7);
      g.stroke();
      for (const [x, y] of [[.5, .5], [.16, .16], [.84, .16], [.16, .84], [.84, .84]]) disc(g, s * x, s * y, s * .045, g.strokeStyle);
    }
    edges(g, s, on, Math.max(.75, s * .06), INK, INK);
    if (s < 12) return;
    g.fillStyle = 'rgba(42,26,12,.25)';
    g.fillRect(s - Math.max(.5, s * .02), 0, Math.max(.5, s * .02), s);
    g.fillRect(0, s - Math.max(.5, s * .02), s, Math.max(.5, s * .02));
  },
  bare(g, s) {
    g.fillStyle = BED;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(94,65,32,.4)'; // ruled, and not yet painted
    g.lineWidth = Math.max(.5, s * .03);
    g.strokeRect(0, 0, s, s);
    disc(g, s * .5, s * .5, s * .05, 'rgba(94,65,32,.45)');
  },
};
