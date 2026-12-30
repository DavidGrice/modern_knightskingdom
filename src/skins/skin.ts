// What a style is made of, apart from its stylesheet (skin.css in its folder, which its index.ts imports).
import type { SkillId } from '@/game/types';
import type { LandPiece } from '@/lib/land';
import type { Bead, MapSign } from '@/lib/mapMarks';
import type { MarkName, Substance } from '@/lib/marks';

type Pen = CanvasRenderingContext2D;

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
  stone: (g: Pen, s: number, colour: string, on: number, n: number) => void;
  /** a place where none lies yet */
  bare: (g: Pen, s: number, n: number) => void;
}

/** How large a piece of land is drawn: dots of the screen to a metre, and how many metres wide the finest line is that one still
 *  sees well. (Whatever has a size of its own in the world is told in metres; a line, a hatching, a halo in so many of these.) */
export interface MapScale { readonly dots: number; readonly thin: number }

/** Something that stands up on a map drawn from the side: one of the style's own pictures, and where its foot is. It reaches as far
 *  as `size` to the left and the right of that, 1.7 times as far up, and 0.3 times as far down (metres). */
export interface Stand { readonly x: number; readonly z: number; readonly picture: string; readonly size: number }

/** the hour, for the ring: where the light in the sky stands (degrees from north, as a clock goes), and whether it is the moon.
 *  Null under a roof. */
export type HourOnRing = { readonly bearing: number; readonly night: boolean } | null;

/** What a style draws the map with, and the ring round it, which is the compass and the clock (components/hud/map/).
 *
 *  The land is painted in metres, where things are in the world. Everything else in points, of which the map's edge is a hundred
 *  from its middle: nought is the middle of the mark, or of the ring, whose outer edge is at 134 and which may reach out to 154. */
export interface MapStyle {
  /** all of a piece of land, once: it is turned with the player afterwards, so that no light falls on it from one side only */
  land: (g: Pen, piece: LandPiece, scale: MapScale) => void;
  /** What stands up on it, for a style that sees it from the side. It is set on the land at every look, upright however that is
   *  turned, and what is nearer before what is farther. */
  stands?: (piece: LandPiece, scale: MapScale) => Stand[];
  /** one such picture, in metres, its foot at nought */
  stand?: (g: Pen, picture: string, size: number, scale: MapScale) => void;

  /** each told from the others by its shape. `you` points up. */
  signs: Readonly<Record<MapSign, (g: Pen) => void>>;
  /** a place, or somebody of note, by a mark; `hostile`: it is no friend's */
  pin: (g: Pen, mark: MarkName, hostile: boolean) => void;
  /** something to be gathered there */
  find: (g: Pen, mark: MarkName) => void;
  /** round a foe who has been marked, `strength` 1 to 0 as that wears off */
  marked: (g: Pen, strength: number) => void;

  /** the ring, with north at the top: it is turned as the land is */
  dial: (g: Pen, hour: HourOnRing) => void;
  /** the letter of one of the four winds, set upright on the ring; left out by a style that writes them on its dial */
  letter?: (g: Pen, wind: 'N' | 'E' | 'S' | 'W') => void;
  /** the sun or the moon, set upright on the ring; left out by a style that shows it by its dial alone */
  light?: (g: Pen, night: boolean) => void;
  /** set upright on the ring */
  bead: (g: Pen, what: Bead) => void;
}

export interface Skin {
  /** Paints the cover: what stands behind the front door's screens. The knight stands before its emblem. */
  cover: (g: Pen, view: CoverView) => void;
  stones: Stones;
  map: MapStyle;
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
