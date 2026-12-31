// The large map, painted: the land from straight above with north at the top, and over that, on a sheet of its own, what is marked
// there and whoever looks at it.
import type { Box, Land } from '@/lib/land';
import type { MapMark } from '@/lib/mapMarks';
import type { MapStyle } from '@/skins/skin';
import type { Look } from './look';
import { squares, type Squares } from './squares';
import { MARK_ROOM, marksIn, type Onto } from './stamps';

type Pen = CanvasRenderingContext2D;

/** so long the land may take of the time there is for a picture of the game (milliseconds): nobody walks while the map is open */
const SPARE_MS = 8;
/** so many of its squares stay as they are when one has moved on, for whoever comes back */
const SPARE = 24;
/** and so many of the scales it has been looked at in: the last ones, for whoever steps back */
const SCALES = 3;

/** `thin`: how many dots the finest line is wide, `point`: how many of them are a point of the marks (skins/skin.ts, `MapStyle`) */
export function largeMap(style: MapStyle, thin: number, point: number) {
  const marks = marksIn(style, point), known = new Map<number, Squares>(); // (by their scale, the one looked at last is the last)

  /** where on a sheet of this size a place is, which begins at a whole dot, or null for what `reaches` not as far as the sheet */
  const ontoOf = ({ x, z, dots }: Look, wide: number, high: number) => {
    const left0 = Math.round(wide / 2 - x * dots), top0 = Math.round(high / 2 - z * dots);
    const onto: Onto = (mx, mz, reaches = 0) => {
      const left = left0 + mx * dots, top = top0 + mz * dots, by = reaches * dots;
      return left < -by || left > wide + by || top < -by || top > high + by ? null : [left, top];
    };
    return { left0, top0, onto };
  };

  return {
    /** Paints the land as it is seen now, in squares of this `scale` (dots to a metre), which it is seen at as soon as it rests. While
     *  they are still being painted there lies beneath them what is known of it in others. Whether there is more to be painted. */
    paintLand(g: Pen, land: Land, look: Look, scale: number): boolean {
      const { width: wide, height: high } = g.canvas, { x, z, dots } = look, { left0, top0, onto } = ontoOf(look, wide, high);
      const on = known.get(scale) ?? squares(style, scale, thin, SPARE);
      known.delete(scale);
      known.set(scale, on);
      for (const oldest of known.keys()) { if (known.size <= SCALES) break; known.delete(oldest); }
      for (const one of known.values()) one.show(land);
      const seen: Box = { minX: x - wide / 2 / dots, maxX: x + wide / 2 / dots, minZ: z - high / 2 / dots, maxZ: z + high / 2 / dots };
      const more = on.paint(seen, SPARE_MS);

      const lay = (one: Squares): void => {
        const times = dots / one.dots, { side } = one;
        one.each(seen, (picture, left, top) => {
          // (from one whole dot to another, or there would be a hair between two of them)
          const l = Math.round(left0 + left * times), t = Math.round(top0 + top * times);
          g.drawImage(picture, l, t, Math.round(left0 + (left + side) * times) - l, Math.round(top0 + (top + side) * times) - t);
        });
      };
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, wide, high);
      if (more) [...known.values()].filter((one) => one !== on).sort((a, b) => a.dots - b.dots).forEach(lay);
      lay(on);
      on.standUp(g, seen, onto, dots / on.dots);
      return more;
    },

    /** Paints all that is marked on it, and `you`: where whoever looks at it is, and which way they look (radians, as a clock goes from
     *  the north). */
    paintMarks(g: Pen, look: Look, all: readonly MapMark[], you: { x: number; z: number; looks: number }): void {
      const { width: wide, height: high } = g.canvas, { onto } = ontoOf(look, wide, high);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, wide, high);
      const reaches = (MARK_ROOM * point) / look.dots; // (one is to be seen as long as anything of it is)
      marks.all(g, all, (mx, mz) => onto(mx, mz, reaches));
      const at = onto(you.x, you.z, reaches);
      if (at) marks.you(g, at, you.looks);
    },

    /** Nobody looks at it any more: only the scale it was looked at in last is kept, for whoever opens it again. */
    tidy(): void { for (const scale of [...known.keys()].slice(0, -1)) known.delete(scale); },
  };
}
