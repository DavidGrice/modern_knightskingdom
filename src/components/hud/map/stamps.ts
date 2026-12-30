// What is set down on a map over its land, on the round one and on the large one alike: the signs, the pins and whatever can be
// gathered, and whoever looks at it. Each is painted once, and copied from there.
//
// A mark is told in points, of which the edge of the round map is a hundred from its middle (skins/skin.ts, `MapStyle`).
import type { MapMark, MapSign } from '@/lib/mapMarks';
import type { MapStyle } from '@/skins/skin';

type Pen = CanvasRenderingContext2D;

/** Pictures that are painted once, so many dots to a unit, and set down as often as they are wanted. */
export function stamps(dots: number) {
  const made = new Map<string, HTMLCanvasElement>();
  /** `paint` paints it when it is first asked for: it has room for `half` units to either side, and for `up` above nought */
  return (name: string, half: number, up: number, paint: (g: Pen) => void): HTMLCanvasElement => {
    let one = made.get(name);
    if (!one) {
      made.set(name, one = document.createElement('canvas'));
      one.width = one.height = Math.ceil(2 * half * dots);
      const g = one.getContext('2d');
      g?.setTransform(dots, 0, 0, dots, half * dots, up * dots);
      if (g) paint(g);
    }
    return one;
  };
}

/** Where on the sheet a place in the land is (dots), or null if nothing is to be seen there of what `reaches` so far from it (metres). */
export type Onto = (x: number, z: number, reaches?: number) => readonly [left: number, top: number] | null;

/** room enough for a mark with its halo, to every side (points) */
export const MARK_ROOM = 24;
/** of those of note who stand together only the first gets a pin: nearer than this to it no other could be made out (points) */
const PINS_APART = 9;

/** The marks of a style, so many dots to a point. */
export function marksIn(style: MapStyle, point: number) {
  const stamp = stamps(point);
  /** one of them upright, its middle there */
  const set = (g: Pen, x: number, y: number, name: string, paint: (g: Pen) => void, room = MARK_ROOM): void => {
    const one = stamp(name, room, room, paint);
    g.drawImage(one, Math.round(x - one.width / 2), Math.round(y - one.height / 2));
  };
  const sign = (g: Pen, x: number, y: number, as: NonNullable<MapMark['as']>): void => {
    if (typeof as === 'string') set(g, x, y, as, style.signs[as]);
    else if ('pin' in as) set(g, x, y, `pin ${as.pin} ${!!as.hostile}`, (pen) => style.pin(pen, as.pin, !!as.hostile));
    else set(g, x, y, `find ${as.find}`, (pen) => style.find(pen, as.find));
  };
  return {
    set, sign,
    /** whoever looks at the map, and which way that is on it (radians, as a clock goes; 0 is up) */
    you(g: Pen, [x, y]: readonly [number, number], looks: number): void {
      const you = stamp('you' satisfies MapSign, MARK_ROOM, MARK_ROOM, style.signs.you);
      g.translate(x, y);
      g.rotate(looks);
      g.drawImage(you, -you.width / 2, -you.height / 2);
      g.setTransform(1, 0, 0, 1, 0, 0);
    },
    /** all that is marked, the later over the earlier */
    all(g: Pen, marks: readonly MapMark[], onto: Onto): void {
      const pins: (readonly [number, number])[] = [];
      for (const { x, z, as, plain = 1, marked = 0 } of marks) {
        const at = as && onto(x, z);
        if (!at) continue;
        if (typeof as !== 'string' && 'pin' in as) {
          if (pins.some(([left, top]) => Math.hypot(left - at[0], top - at[1]) < PINS_APART * point)) continue;
          pins.push(at);
        }
        g.globalAlpha = plain;
        if (marked) set(g, ...at, `marked ${marked.toFixed(1)}`, (pen) => style.marked(pen, Number(marked.toFixed(1))));
        sign(g, ...at, as);
      }
      g.globalAlpha = 1;
    },
  };
}
