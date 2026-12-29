// What a style is made of, apart from its stylesheet (skin.css in its folder, which its index.ts imports).
import type { SkillId } from '@/game/types';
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

/** The sides on which a stone runs on into its own plate, as bits; on the others the plate ends. */
export const SIDES = { left: 1, above: 2, right: 4, below: 8 } as const;

/** What a style lays a mosaic of, the shields and floors of the great hall: stone by stone, seen from above and lit from the
 *  upper left. A stone is painted once in every colour and size it is needed in, and copied from there. */
export interface Stones {
  /** each skill's colour, `#rrggbb`: green, silver, red, gold, purple, black and blue, as this style has them. Whatever else a
   *  floor needs is mixed from these */
  dyes: Readonly<Record<SkillId, string>>;
  /** what the stones lie on */
  bed: string;
  /** a shield's rim, from its upper left to its lower right */
  rim: readonly [string, string, string, string];
  /** Paints a stone `s` wide, its upper left corner at nought. `on`: the sides on which it runs on into its own plate
   *  (`SIDES`). `n`, 0 to 6, is which one it is of seven that need not be quite alike. */
  stone: (g: CanvasRenderingContext2D, s: number, colour: string, on: number, n: number) => void;
  /** a place where none lies yet */
  bare: (g: CanvasRenderingContext2D, s: number, n: number) => void;
}

export interface Skin {
  /** Paints the cover: what stands behind the front door's screens. The knight stands before its emblem. */
  cover: (g: CanvasRenderingContext2D, view: CoverView) => void;
  stones: Stones;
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
