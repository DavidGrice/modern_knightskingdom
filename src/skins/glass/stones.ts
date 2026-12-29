import { corners, linear, tint, within } from '../paint';
import type { Stones } from '../skin';

const BED = '#8fc3d8';

/** Aero Glass Realm: buttons of glass, light from above caught in their upper half and thrown back from below. */
export const stones: Stones = {
  dyes: { woodcutting: '#3aa845', building: '#eef7fb', combat: '#e8392f', farming: '#ffc21f', mining: '#8f55d6', smithing: '#33444f', fishing: '#1b8fe0' },
  bed: BED,
  rim: ['#ffffff', '#a9d8ec', '#e6f8ff', '#4f9fc0'],
  stone(g, s, colour, on) {
    const gap = Math.max(.75, s * .05), [x, y, wide, high] = within(s, on, gap), round = corners(on, s * .26);
    g.fillStyle = BED;
    g.fillRect(0, 0, s, s);
    g.beginPath();
    g.roundRect(x, y, wide, high, round);
    g.fillStyle = linear(g, 0, 0, 0, s, [0, tint(colour, .34)], [.48, colour], [.52, tint(colour, -.2)], [1, tint(colour, .3)]);
    g.fill();
    g.strokeStyle = tint(colour, -.45);
    g.lineWidth = Math.max(.5, s * .03);
    if (!on) g.stroke();
    if (s < 9) return;
    g.beginPath(); // the light on it
    g.roundRect(x + s * .08, y + s * .05, wide - s * .16, high * .4, s * .18);
    g.fillStyle = linear(g, 0, y, 0, y + high * .45, [0, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,.12)']);
    g.fill();
  },
  bare(g, s) {
    g.fillStyle = BED;
    g.fillRect(0, 0, s, s);
    g.beginPath();
    g.roundRect(s * .1, s * .1, s * .8, s * .8, s * .22);
    g.fillStyle = linear(g, 0, 0, 0, s, [0, 'rgba(20,80,110,.3)'], [.3, 'rgba(20,80,110,.12)'], [1, 'rgba(255,255,255,.34)']);
    g.fill();
  },
};
