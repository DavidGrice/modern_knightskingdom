import { chance, disc, edges, lightness, polygon, radial, tint } from '../paint';
import type { Stones } from '../skin';

const NIGHT = '#170c36', GOLD = '#e2b95f';

/** Astral Almanac: enamel between wires of gold, with a star in it here and there. */
export const stones: Stones = {
  dyes: { woodcutting: '#2a8c63', building: '#e4daf4', combat: '#c22f4c', farming: '#e6b23c', mining: '#8b52d6', smithing: '#4b4370', fishing: '#3a74d8' },
  bed: NIGHT,
  rim: ['#fff0c0', '#c79a40', '#f8df9c', '#7a5620'],
  stone(g, s, colour, on, n) {
    g.fillStyle = radial(g, s * .5, s * .5, 0, s * .8, [0, tint(colour, .2)], [.6, colour], [1, tint(colour, -.3)]);
    g.fillRect(0, 0, s, s);
    if (s > 12) {
      const x = s * (.3 + .4 * chance(n)), y = s * (.3 + .4 * chance(n + 5)), r = s * (n % 3 ? .06 : .17);
      star(g, x, y, r, lightness(colour) > .6 ? 'rgba(60,30,90,.55)' : 'rgba(255,244,205,.8)');
    }
    edges(g, s, on, Math.max(.9, s * .065), GOLD, '#a87b2c');
  },
  bare(g, s, n) {
    g.fillStyle = NIGHT;
    g.fillRect(0, 0, s, s);
    disc(g, s * .5, s * .5, s * .32, 'rgba(120,90,190,.16)');
    star(g, s * .5, s * .5, s * (n % 3 ? .07 : .13), 'rgba(226,185,95,.7)');
  },
};

/** a star of four points */
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void {
  const waist = r * .24;
  polygon(g, [[x, y - r], [x + waist, y - waist], [x + r, y], [x + waist, y + waist], [x, y + r], [x - waist, y + waist], [x - r, y], [x - waist, y - waist]]);
  g.fillStyle = colour;
  g.fill();
}
