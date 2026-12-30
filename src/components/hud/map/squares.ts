// The land of a map, painted in squares that lie side by side: each once and off the screen, when it is first wanted, and again
// only when something on it has changed. So the small map and the large one can both be as rich as a picture and cost nothing
// while one looks at them.
import { changedIn, isSameGround, meet, pieceOf, type Box, type Land } from '@/lib/land';
import type { MapScale, MapStyle, Stand } from '@/skins/skin';
import { stamps, type Onto } from './stamps';

export interface Squares {
  /** dots of the screen to a metre */
  readonly dots: number;
  /** how many metres and how many dots a square is wide: both are whole */
  readonly metres: number;
  readonly side: number;
  /** Whether this is the land that is shown, or is that land with something on it changed; and any is before there is one. */
  isOf: (land: Land) => boolean;
  /** This is the land now. What of it has not changed is not painted again, and what has is seen as it was until it is. */
  show: (land: Land) => void;
  /** Paints what is not painted yet of the squares in this box, or not as it is now, the nearest to its middle first, until that has
   *  taken so many milliseconds: one at the least. Whether there was one to paint. What is in the box is remembered, however much
   *  that is. */
  paint: (box: Box, ms: number) => boolean;
  /** `each` for the squares in this box that are painted, with where they begin (dots, counted from the middle of the world) */
  each: (box: Box, each: (picture: HTMLCanvasElement, left: number, top: number) => void) => void;
  /** Sets down what stands up on these squares, from the farthest to the nearest. `onto`: where on the sheet its foot is, or null
   *  for what is not to be seen; `times`: how many times as large it is there. */
  standUp: (g: CanvasRenderingContext2D, box: Box, onto: Onto, times?: number) => void;
}

/** so many dots wide a square is, or nearly, but never more metres than this: small enough that one is painted between two pictures of
 *  the game, also on a map of much land with few dots to a metre, for what there is to paint goes by the metre as well */
const WIDE = 180;
const WIDEST = 64;
/** So near to a square its painter is still told what there is: broad lines and shadows reach over from the next one. No drawing's do
 *  so by more than eight of its finest lines, or four metres. */
const NEAR = 4, REACH = 8;

/** How a land is cut into squares, `dots` of the screen to a metre (it will be as nearly that as makes the squares whole) and the finest
 *  line `thin` of them wide: how many metres and how many dots each is wide, its scale, and how far round it its painter is told
 *  what there is (metres). */
export function cut(dots: number, thin: number): { metres: number; side: number; scale: MapScale; near: number } {
  const metres = Math.min(WIDEST, 2 ** Math.round(Math.log2(WIDE / dots))), side = Math.max(1, Math.round(metres * dots)), scale = { dots: side / metres, thin: (thin * metres) / side };
  return { metres, side, scale, near: Math.max(NEAR, REACH * scale.thin) };
}
/** as nearly so many dots to a metre as makes the squares whole. (Twice, for it may be just so many that the squares are of another size.) */
export const wholeDots = (dots: number): number => cut(cut(dots, 0).scale.dots, 0).scale.dots;

/** `spare`: how many squares are remembered beside those that are wanted */
export function squares(style: MapStyle, dots: number, thin: number, spare: number): Squares {
  const { metres, side, scale, near } = cut(dots, thin), stamp = stamps(scale.dots);
  /** the one wanted last is the last; `old`: something on it is another by now */
  const painted = new Map<string, { picture: HTMLCanvasElement; stands: readonly Stand[]; box: Box; old: boolean }>();
  let shown: Land | null = null;

  const inBox = ({ minX, maxX, minZ, maxZ }: Box): [col: number, row: number][] => {
    const all: [number, number][] = [];
    for (let row = Math.floor(minZ / metres); row * metres < maxZ; row++) for (let col = Math.floor(minX / metres); col * metres < maxX; col++) all.push([col, row]);
    return all;
  };
  const paintOne = (land: Land, col: number, row: number): void => {
    const box = { minX: col * metres, maxX: (col + 1) * metres, minZ: row * metres, maxZ: (row + 1) * metres }, picture = document.createElement('canvas');
    picture.width = picture.height = side;
    const g = picture.getContext('2d'), piece = pieceOf(land, box, near);
    if (g) {
      g.setTransform(scale.dots, 0, 0, scale.dots, -col * side, -row * side);
      style.land(g, piece, scale);
    }
    // (what stands near the edge is told by both squares it could be seen on, and is on that which has its foot)
    const stands = style.stands?.(piece, scale).filter(({ x, z }) => x >= box.minX && x < box.maxX && z >= box.minZ && z < box.maxZ) ?? [];
    painted.set(`${col},${row}`, { picture, stands, box, old: false });
  };
  const inIt = (box: Box) => inBox(box).flatMap(([col, row]) => { const square = painted.get(`${col},${row}`); return square ? [{ ...square, col, row }] : []; });

  return {
    dots: scale.dots, metres, side,
    isOf: (land) => !shown || isSameGround(shown, land),
    show(land) {
      if (land === shown) return;
      if (shown && isSameGround(shown, land)) {
        const changed = changedIn(shown, land, near);
        for (const square of painted.values()) if (changed.some((one) => meet(one, square.box))) square.old = true;
      } else painted.clear();
      shown = land;
    },
    paint(box, ms) {
      const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2, from = performance.now();
      const wanted = shown ? inBox(box) : [], missing: { col: number; row: number; bare: boolean; far: number }[] = [];
      for (const [col, row] of wanted) {
        const name = `${col},${row}`, square = painted.get(name);
        if (square) { painted.delete(name); painted.set(name, square); }
        if (!square || square.old) missing.push({ col, row, bare: !square, far: Math.hypot((col + 0.5) * metres - x, (row + 0.5) * metres - z) });
      }
      missing.sort((a, b) => Number(b.bare) - Number(a.bare) || a.far - b.far); // (where nothing is yet comes first)
      for (const [n, { col, row }] of missing.entries()) {
        if (n && performance.now() - from > ms) break;
        paintOne(shown!, col, row);
      }
      for (const oldest of painted.keys()) { if (painted.size <= wanted.length + spare) break; painted.delete(oldest); }
      return missing.length > 0;
    },
    each: (box, each) => inIt(box).forEach(({ picture, col, row }) => each(picture, col * side, row * side)),
    standUp(g, box, onto, times = 1) {
      const { stand } = style, seen: { picture: string; size: number; at: readonly [left: number, top: number] }[] = [];
      if (!stand) return;
      for (const { stands } of inIt(box)) {
        for (const { x, z, picture, size } of stands) {
          const at = onto(x, z, size * 1.7);
          if (at) seen.push({ picture, size, at });
        }
      }
      seen.sort((a, b) => a.at[1] - b.at[1]);
      for (const { picture, size, at: [left, top] } of seen) {
        const one = stamp(`${picture} ${size}`, size, 1.7 * size, (pen) => stand(pen, picture, size, scale)), by = size * scale.dots * times;
        if (times === 1) g.drawImage(one, Math.round(left - by), Math.round(top - 1.7 * by));
        else g.drawImage(one, left - by, top - 1.7 * by, one.width * times, one.height * times);
      }
    },
  };
}
