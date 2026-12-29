import { corners, linear, radial, tint, within } from '../paint';
import type { Stones } from '../skin';

const BED = '#8b98a5';

/** Y2K Chrome: drops of coloured gel in a tray of chrome. */
export const stones: Stones = {
  dyes: { woodcutting: '#58b52c', building: '#f1f6f9', combat: '#ee3350', farming: '#ffb21f', mining: '#9a62ee', smithing: '#37434e', fishing: '#239fe6' },
  bed: BED,
  rim: ['#ffffff', '#9aa6b2', '#f6f9fb', '#66727f'],
  stone(g, s, colour, on) {
    const [x, y, wide, high] = within(s, on, Math.max(.75, s * .07));
    g.fillStyle = linear(g, 0, 0, 0, s, [0, '#6c7884'], [.5, '#c9d2da'], [1, '#f4f8fa']);
    g.fillRect(0, 0, s, s);
    g.beginPath();
    g.roundRect(x, y, wide, high, corners(on, s * .34));
    g.fillStyle = radial(g, s * .5, s * .78, 0, s * .8, [0, tint(colour, .42)], [.55, colour], [1, tint(colour, -.32)]);
    g.fill();
    if (s < 9) return;
    g.beginPath();
    g.ellipse(s * .42, s * .27, s * .2, s * .1, -.35, 0, 7);
    g.fillStyle = 'rgba(255,255,255,.82)';
    g.fill();
  },
  bare(g, s) {
    g.fillStyle = linear(g, 0, 0, 0, s, [0, '#a5b0bb'], [1, '#c3ccd4']);
    g.fillRect(0, 0, s, s);
    g.beginPath();
    g.roundRect(s * .12, s * .12, s * .76, s * .76, s * .3);
    g.fillStyle = linear(g, 0, 0, 0, s, [0, '#5f6b77'], [.4, '#8a96a2'], [1, '#e4eaef']);
    g.fill();
  },
};
