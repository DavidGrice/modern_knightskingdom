// What a style is made of, apart from its stylesheet (skin.css in its folder, which its index.ts imports).
import type { Substance } from '@/lib/marks';

/** The sheet a cover is painted on, in units of its own: about 1600 x 900 of them, more to the sides or above and below
 *  where the window has another shape. The emblem's middle is at `cx`, `cy`; `page` is how much at the left is the page
 *  that the name of the game and the menu stand on, 0 where they stand elsewhere (view.ts). */
export interface CoverView {
  w: number;
  h: number;
  cx: number;
  cy: number;
  page: number;
}

export interface Skin {
  /** Paints the cover: what stands behind the front door's screens. The knight stands before its emblem. */
  cover: (g: CanvasRenderingContext2D, view: CoverView) => void;
  /** The typefaces its words are set in, as the canvas and `document.fonts` name them (`400 1em "New Rocker"`). */
  faces: readonly string[];
  /** The light the knight before the emblem stands in: from above and below, from in front, and round the edges from
   *  behind at the left and the right. */
  light: { above: string; below: string; front: string; left: string; right: string };
  /** What stands where one looks, over the world: the lines of a ring (or whatever is one here) and of the dot in it, in a
   *  square from -24 to 24. */
  reticle: { ring: string; dot: string };
  /** Where its marks are filled with colours that run into one another: from the top down, under a glint of white. Its sheet
   *  asks for them by what a mark is made of (`fill: url(#dye-steel)`), which no stylesheet can say by itself. */
  dyes?: Record<Substance, readonly [string, string, string]>;
}
