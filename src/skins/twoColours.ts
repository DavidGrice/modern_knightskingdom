import { disc, edges } from './paint';
import type { Stones } from './skin';

/** Stones for whoever asked for stronger contrast: a style's own ink on its own plain page and nothing else, whatever the
 *  style. All of them are the colour of the page; whoever lays them sets the mark of its skill on every one. */
export function twoColours(ink: string, page: string): Stones {
  return {
    dyes: { woodcutting: page, building: page, combat: page, farming: page, mining: page, smithing: page, fishing: page },
    bed: page,
    rim: [ink, ink, ink, ink],
    stone(g, s, colour, on) {
      g.fillStyle = colour;
      g.fillRect(0, 0, s, s);
      edges(g, s, on, Math.max(1, s * .08), ink, ink);
    },
    bare(g, s) {
      g.fillStyle = page;
      g.fillRect(0, 0, s, s);
      disc(g, s * .5, s * .5, Math.max(.75, s * .05), ink);
    },
  };
}
