import { chance, disc, edges, linear, ring, tint } from '../paint';
import type { Stones } from '../skin';

const INK = '#16202a', BED = '#8b98a4';

/** Master Builder: plastic bricks with a stud on every place, pressed onto a grey plate. */
export const stones: Stones = {
  dyes: { woodcutting: '#2f9a48', building: '#eceff2', combat: '#d6281f', farming: '#f6c61c', mining: '#7d3fb0', smithing: '#2a2e35', fishing: '#2a7de1' },
  bed: BED,
  rim: ['#ffffff', '#c9d3dc', '#f4f8fb', '#8995a1'],
  stone(g, s, colour, on) {
    g.fillStyle = colour;
    g.fillRect(0, 0, s, s);
    edges(g, s, on, Math.max(1, s * .075), tint(colour, .4), tint(colour, -.28));
    stud(g, s, colour);
    edges(g, s, on, Math.max(.5, s * .03), INK, INK);
  },
  bare(g, s, n) {
    g.fillStyle = tint(BED, chance(n) * .06);
    g.fillRect(0, 0, s, s);
    stud(g, s, BED);
  },
};

function stud(g: CanvasRenderingContext2D, s: number, colour: string): void {
  disc(g, s * .545, s * .57, s * .315, 'rgba(0,0,0,.26)');
  disc(g, s * .5, s * .5, s * .31, tint(colour, -.18));
  disc(g, s * .49, s * .485, s * .275, linear(g, s * .25, s * .2, s * .75, s * .8, [0, tint(colour, .32)], [.55, colour], [1, tint(colour, -.1)]));
  if (s > 14) ring(g, s * .49, s * .485, s * .235, Math.max(.6, s * .03), linear(g, s * .25, s * .25, s * .5, s * .5, [0, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']));
}
