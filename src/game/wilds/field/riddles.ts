// The riddles of the First Builders' Field: on each of three stone tables a shape is cut, and beside it lie a handful of bricks that fill
// it, every one of them, and leave no stud bare. Each has one answer (and what that is in a mirror).
//
// This is the board and its rules; the window that one plays it in is components/hud/riddle/, and what solving one brings is
// store/slices/placesSlice.ts's.

/** a brick to be laid: how many studs it covers along each side */
export interface Piece { w: number; d: number }
export type RiddleId = 'gate' | 'tower' | 'crown';
export interface Riddle {
  id: RiddleId;
  name: string;
  /** what is cut into the table: X where a stud is to be covered */
  shape: readonly string[];
  pieces: readonly Piece[];
}
const pieces = (...all: readonly (readonly [number, number])[]): Piece[] => all.map(([w, d]) => ({ w, d }));

export const RIDDLES: readonly Riddle[] = [
  {
    id: 'gate', name: 'The Gate',
    shape: ['XXXXXXXX', 'XXXXXXXX', 'XX....XX', 'XX....XX', 'XX....XX'],
    pieces: pieces([8, 1], [3, 2], [3, 1], [3, 1], [2, 2], [2, 2]),
  },
  {
    id: 'tower', name: 'The Tower',
    shape: ['XX.XX.XX', 'XXXXXXXX', '.XXXXXX.', '.XX..XX.', '.XX..XX.', 'XXX..XXX'],
    pieces: pieces([6, 1], [6, 1], [3, 2], [3, 1], [3, 1], [3, 1], [2, 1], [2, 1], [2, 1], [1, 1]),
  },
  {
    id: 'crown', name: 'The Crown',
    shape: ['X...XX...X', 'XX.XXXX.XX', 'XXXXXXXXXX', 'XXXXXXXXXX', 'XXXXXXXXXX'],
    pieces: pieces([6, 2], [8, 1], [4, 1], [4, 1], [4, 1], [4, 1], [3, 1], [2, 1], [1, 1]),
  },
];
/** the colors of a riddle's bricks, one after the other */
export const HUES = ['#b5402f', '#e0b32e', '#2f62a8', '#3d8a45', '#d9d4c3', '#d0732a', '#7b4a9c', '#3a3d42'] as const;
export const RIDDLE_BY_ID = Object.fromEntries(RIDDLES.map((riddle) => [riddle.id, riddle])) as Record<RiddleId, Riddle>;

/** a piece on the table: the stud that its north-west corner is on, and whether it lies across (its `d` from west to east) */
export interface Placed { x: number; z: number; across: boolean }
/** where each of a riddle's pieces lies; null: beside the table still */
export type Laid = readonly (Placed | null)[];

export const sizeLaid = ({ w, d }: Piece, across: boolean): [w: number, d: number] => (across ? [d, w] : [w, d]);
const covers = (piece: Piece, { x, z, across }: Placed, sx: number, sz: number): boolean => {
  const [w, d] = sizeLaid(piece, across);
  return sx >= x && sx < x + w && sz >= z && sz < z + d;
};
/** which piece lies on a stud; -1: none */
export const pieceOn = ({ pieces: all }: Riddle, laid: Laid, x: number, z: number): number => laid.findIndex((at, i) => at && covers(all[i], at, x, z));
export const isCut = ({ shape }: Riddle, x: number, z: number): boolean => shape[z]?.[x] === 'X';

/** whether a piece can be laid there: on the cut shape, and on nothing else */
export function canLay(riddle: Riddle, laid: Laid, piece: number, { x, z, across }: Placed): boolean {
  const [w, d] = sizeLaid(riddle.pieces[piece], across), others = laid.map((at, i) => (i === piece ? null : at));
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (!isCut(riddle, x + i, z + j) || pieceOn(riddle, others, x + i, z + j) >= 0) return false;
  return true;
}
/** Where a piece goes that is to cover the stud (x, z): with its north-west corner there, if that can be, or else as near to that as there
 *  is room for it. Null if there is none. */
export function placeFor(riddle: Riddle, laid: Laid, piece: number, x: number, z: number, across: boolean): Placed | null {
  const [w, d] = sizeLaid(riddle.pieces[piece], across);
  for (let far = 0; far <= w + d - 2; far++) for (let back = 0; back <= far; back++) {
    if (back >= w || far - back >= d) continue;
    const at = { x: x - back, z: z - (far - back), across };
    if (canLay(riddle, laid, piece, at)) return at;
  }
  return null;
}
/** (as many studs lie in the pieces as in the shape, so whoever has laid them all has filled it) */
export const isSolved = (laid: Laid): boolean => laid.every(Boolean);

/** One answer to a riddle, looked for as one does it with bricks: the first stud that is bare is covered with each piece in turn. */
export function answerTo(riddle: Riddle): Placed[] | null {
  const laid: (Placed | null)[] = riddle.pieces.map(() => null), wide = riddle.shape[0].length;
  const goOn = (from: number): boolean => {
    let at = from;
    while (at < wide * riddle.shape.length && (!isCut(riddle, at % wide, Math.floor(at / wide)) || pieceOn(riddle, laid, at % wide, Math.floor(at / wide)) >= 0)) at++;
    if (at === wide * riddle.shape.length) return isSolved(laid);
    const tried = new Set<string>();
    for (const [i, { w, d }] of riddle.pieces.entries()) {
      if (laid[i] || tried.has(`${w} ${d}`)) continue;
      tried.add(`${w} ${d}`);
      for (const across of w === d ? [false] : [false, true]) {
        const place = { x: at % wide, z: Math.floor(at / wide), across };
        if (!canLay(riddle, laid, i, place)) continue;
        laid[i] = place;
        if (goOn(at + 1)) return true;
        laid[i] = null;
      }
    }
    return false;
  };
  return goOn(0) ? laid as Placed[] : null;
}
