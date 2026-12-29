import { chance, disc, edges, linear, mixed, tint, within } from '../paint';
import { SIDES, type Stones } from '../skin';

const BED = '#6b4322', THREAD = '#f0dfb6';

/** Guild Leather: patches of dyed hide, sewn down along their edges. */
export const stones: Stones = {
  dyes: { woodcutting: '#5f7d35', building: '#e4d3a8', combat: '#9f2f20', farming: '#d9a02c', mining: '#70416f', smithing: '#35281e', fishing: '#3a6685' },
  bed: BED,
  rim: ['#f3d9a0', '#b98a3c', '#e8c679', '#6e4a17'],
  stone(g, s, colour, on, n) {
    g.fillStyle = linear(g, 0, 0, s, s, [0, tint(colour, .1 + chance(n) * .06)], [1, tint(colour, -.12)]);
    g.fillRect(0, 0, s, s);
    if (s > 12) { // its grain
      for (let i = 0; i < 10; i++) disc(g, chance(n * 5 + i) * s, chance(n * 7 + i * 3) * s, s * (.012 + .022 * chance(n + i)), i % 2 ? 'rgba(255,240,210,.14)' : 'rgba(30,14,4,.2)');
    }
    edges(g, s, on, Math.max(.75, s * .05), mixed(colour, '#fff3d6', .3), 'rgba(30,14,4,.6)');
    if (s < 12) return;
    g.strokeStyle = THREAD;
    g.lineWidth = Math.max(.9, s * .045);
    g.lineCap = 'round';
    g.setLineDash([s * .17, s * .163]); // (three stitches to a stone, so that they go on from one to the next)
    const [x, y, wide, high] = within(s, on, s * .14);
    g.beginPath();
    if (!(on & SIDES.above)) { g.moveTo(x || s * .08, y); g.lineTo(x + wide, y); }
    if (!(on & SIDES.below)) { g.moveTo(x || s * .08, y + high); g.lineTo(x + wide, y + high); }
    if (!(on & SIDES.left)) { g.moveTo(x, y || s * .08); g.lineTo(x, y + high); }
    if (!(on & SIDES.right)) { g.moveTo(x + wide, y || s * .08); g.lineTo(x + wide, y + high); }
    g.stroke();
    g.setLineDash([]);
  },
  bare(g, s) {
    g.fillStyle = linear(g, 0, 0, s, s, [0, '#74491f'], [1, '#633d1d']);
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(30,14,4,.42)'; // tooled into the hide
    g.lineWidth = Math.max(.6, s * .05);
    g.strokeRect(s * .16, s * .16, s * .68, s * .68);
    g.strokeStyle = 'rgba(255,225,170,.16)';
    g.strokeRect(s * .19, s * .19, s * .68, s * .68);
  },
};
