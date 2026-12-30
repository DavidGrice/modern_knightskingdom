// The round map over the world and the ring about it, painted: the land round whoever looks at it, turned the way they look, what
// stands on it and who is there; and round that the compass, the hour, and what lies past the map's edge.
//
// All but the land is told in points, of which the map's edge is a hundred from its middle (skins/skin.ts, `MapStyle`).
import type { Box, Land } from '@/lib/land';
import { ON_THE_MAP, type Bead, type MapMark } from '@/lib/mapMarks';
import { TURN } from '@/skins/paint';
import type { HourOnRing, MapStyle } from '@/skins/skin';
import { squares, type Squares } from './squares';
import { marksIn, type Onto } from './stamps';

type Pen = CanvasRenderingContext2D;

/** how far the ring's own sheet reaches; where on the ring the letters are, and the sun behind them; and the beads, which sit on its
 *  rim, so that none of them hides a letter (points) */
export const RING_ROOM = 154;
const BAND = 117;
const RIM = 132;
/** a mark farther out than this is past the edge */
const EDGE = 100 * ON_THE_MAP;
/** two beads of a kind that stand nearer to each other than this are one (radians) */
const APART = 0.15;
/** what is laid out round the map's edge, as a share of its reach: so far one can go before it is laid out anew */
const SLACK = 0.2;
/** so far (degrees) the light in the sky goes before the ring is painted anew */
const HOUR_STEP = 0.75;
/** So long the squares of the land may take, of the time there is for a picture of the game (milliseconds): and longer for a map that
 *  one has just opened, until all of it is there. */
const SPARE_MS = 3;
const FIRST_MS = 8;
/** so many squares of the land stay as they are when one has left them behind, for whoever turns back */
const SPARE = 40;
/** and so many maps, each of its own land and reach, for whoever comes back: out of a room, from under a hill */
const KEPT = 3;

export interface RoundView {
  readonly land: Land;
  /** how far one sees on it, from its middle to its edge (metres) */
  readonly reach: number;
  /** what is in the middle of it, and where one stands oneself: there, but on the map of a place that is shown whole */
  readonly x: number;
  readonly z: number;
  readonly youX: number;
  readonly youZ: number;
  /** how far the land is turned, and which way one looks on it (radians, as a clock goes; 0 is up) */
  readonly turn: number;
  readonly looks: number;
  /** the later over the earlier */
  readonly marks: readonly MapMark[];
  readonly hour: HourOnRing;
}

const boxRound = (x: number, z: number, half: number): Box => ({ minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half });

/** Whether the light in the sky has gone so far that one can see it, or there is none any more. */
export const hasMoved = (from: HourOnRing, to: HourOnRing): boolean =>
  (!from || !to ? from !== to : from.night !== to.night || Math.abs(from.bearing - to.bearing) >= HOUR_STEP);

/** The round map of a style, `across` dots wide. `large`: how many times as large as the rest its marks and letters are, more than
 *  once where they would be too small to be made out. `long`: how many dots wide the ring's own sheet is, which reaches as far as
 *  `RING_ROOM`. */
export function roundMap(style: MapStyle, across: number, large = 1, long = Math.ceil((RING_ROOM * across) / 100)) {
  const point = across / 200, stamps = marksIn(style, point * large), sheet = document.createElement('canvas'), dial = document.createElement('canvas');
  /** the maps that are known, the one in use first: its land in squares, and whether all of it has been there once */
  const maps: { reach: number; on: Squares; whole: boolean }[] = [];
  /** where the middle of what is laid out is (metres), and its upper left corner (dots) */
  let laid: { x: number; z: number; left: number; top: number } | null = null;
  let hourOn: HourOnRing | undefined;

  const mapOf = ({ land, reach }: RoundView): (typeof maps)[number] => {
    let known = maps.findIndex((one) => one.reach === reach && one.on.isOf(land));
    if (known < 0) known = maps.push({ reach, on: squares(style, across / 2 / reach, point / 2, SPARE), whole: false }) - 1;
    if (known) { // (not the one that was in use until now)
      maps.unshift(...maps.splice(known, 1));
      maps.length = Math.min(maps.length, KEPT);
      laid = null;
    }
    return maps[0];
  };
  const setOut = ({ x, z, reach }: RoundView, on: Squares): void => {
    const half = reach * (1 + SLACK), wide = Math.ceil(2 * half * on.dots), left = Math.round((x - half) * on.dots), top = Math.round((z - half) * on.dots);
    if (sheet.width !== wide) sheet.width = sheet.height = wide;
    const g = sheet.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, wide, wide);
    on.each(boxRound(x, z, half), (picture, l, t) => g.drawImage(picture, l - left, t - top));
    laid = { x, z, left, top };
  };

  return {
    /** Paints the map, all of it. Whether there is more of its land still to be painted: then it is to be asked again. */
    paintMap(g: Pen, view: RoundView): boolean {
      const { x, z, youX, youZ, reach, turn, looks, marks } = view;
      const map = mapOf(view), { on } = map, { dots } = on, middle = across / 2;
      on.show(view.land);
      const more = on.paint(boxRound(x, z, reach * (1 + 1.5 * SLACK)), map.whole ? SPARE_MS : FIRST_MS); // (which is so wherever the land is another)
      map.whole ||= !more;
      if (more || !laid || Math.max(Math.abs(laid.x - x), Math.abs(laid.z - z)) > reach * SLACK * 0.9) setOut(view, on);

      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, across, across);
      if (laid) {
        const left = laid.left - x * dots, top = laid.top - z * dots;
        g.translate(middle, middle);
        g.rotate(turn);
        if (turn) g.drawImage(sheet, left, top);
        else g.drawImage(sheet, Math.round(middle + left) - middle, Math.round(middle + top) - middle); // (unturned, its dots are the screen's)
        g.setTransform(1, 0, 0, 1, 0, 0);
      }

      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      /** where on the sheet a place in the land is */
      const onto = (mx: number, mz: number) => {
        const east = (mx - x) * dots, south = (mz - z) * dots;
        return [middle + east * cos - south * sin, middle + east * sin + south * cos] as const;
      };
      /** ...if it is no farther than so much from the middle (metres) */
      const nearer = (than: number): Onto => (mx, mz, reaches = 0) => (Math.hypot(mx - x, mz - z) > than + reaches ? null : onto(mx, mz));
      on.standUp(g, boxRound(x, z, reach * 1.1), nearer(reach));
      stamps.all(g, marks, nearer((EDGE / 100) * reach));
      stamps.you(g, onto(youX, youZ), looks);
      return more;
    },

    /** Paints the ring, on its own sheet. */
    paintRing(g: Pen, { x, z, reach, turn, marks, hour }: RoundView): void {
      const middle = long / 2;
      if (hourOn === undefined || hasMoved(hourOn, hour) || dial.width !== long) {
        dial.width = dial.height = long; // (which empties it as well)
        const pen = dial.getContext('2d');
        pen?.setTransform(point, 0, 0, point, middle, middle);
        if (pen) style.dial(pen, hour);
        hourOn = hour;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, long, long);
      g.translate(middle, middle);
      g.rotate(turn);
      g.drawImage(dial, -middle, -middle);
      g.setTransform(1, 0, 0, 1, 0, 0);
      /** at a bearing (radians from north, as a clock goes), and so far from the middle */
      const on = (bearing: number, far: number, name: string, paint: (g: Pen) => void, room?: number) => {
        const angle = bearing + turn;
        stamps.set(g, middle + Math.sin(angle) * far * point, middle - Math.cos(angle) * far * point, name, paint, room);
      };
      const { letter, light } = style;
      if (light && hour) on((hour.bearing * TURN) / 360, BAND, `light ${hour.night}`, (pen) => light(pen, hour.night), RING_ROOM - BAND);
      if (letter) (['N', 'E', 'S', 'W'] as const).forEach((wind, i) => on((i * TURN) / 4, BAND, `letter ${wind}`, (pen) => letter(pen, wind)));
      const told: { bead: Bead; bearing: number }[] = [];
      for (const { x: mx, z: mz, bead } of marks) {
        if (!bead || Math.hypot(mx - x, mz - z) * 100 <= EDGE * reach) continue;
        const bearing = Math.atan2(mx - x, z - mz);
        if (told.some((one) => one.bead === bead && Math.cos(one.bearing - bearing) > Math.cos(APART))) continue;
        told.push({ bead, bearing });
        on(bearing, RIM, `bead ${bead}`, (pen) => style.bead(pen, bead));
      }
    },
  };
}
