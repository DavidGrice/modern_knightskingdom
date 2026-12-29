// How the pieces stand on a chessboard, and which way each may go: the rules of chess, all of them, and no more than those.
// Who the pieces are, and how a game comes to its end, is the match's to say (match.ts).
//
// It is made for the opponent (opponent.ts), who looks at some hundred thousand positions before a move. So a position is
// one board that is changed and changed back, its pieces and its moves are plain numbers, and nothing is copied.
//
// The board is twice as wide as it need be, sixteen squares to a row: a step over its edge ends on a square that is not
// there, and `& 0x88` tells it at once.
import { mulberry32 } from '@/lib/rng';

export type Side = 'white' | 'black';
export type Kind = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

/** a piece on its square: 1 a pawn, 2 a knight, 3 a bishop, 4 a rook, 5 a queen, 6 a king; less than nothing if it is black */
export const KINDS: readonly Kind[] = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;

export interface Position {
  readonly board: Int8Array;
  /** whose move it is: 1 white's, -1 black's */
  turn: 1 | -1;
  /** who may still castle: 1 white to the king's side, 2 to the queen's, 4 and 8 black */
  rights: number;
  /** the square a pawn has just gone over with two steps, where one of the others can take it; -1 if there is none */
  passed: number;
  /** how many moves there have been, each side's counted, since anything was taken or a pawn moved */
  quiet: number;
  /** where the white king is, and the black one */
  readonly kings: [white: number, black: number];
  /** the position as two numbers: whatever is the same in all of the above but `quiet` has the same */
  low: number;
  high: number;
}

/** a move: where from, where to, and what a pawn becomes that has come all the way */
export type Move = number;
const moveOf = (from: number, to: number, becomes = 0): Move => from | (to << 8) | (becomes << 16);
export const fromOf = (move: Move): number => move & 0xff;
export const toOf = (move: Move): number => (move >> 8) & 0xff;
export const becomesOf = (move: Move): number => move >> 16;

const FILES = 'abcdefgh', LETTERS = ' pnbrqk';
/** "e4" of a square, and the other way round */
export const nameOf = (square: number): string => FILES[square & 7] + ((square >> 4) + 1);
export const squareOf = (name: string): number => FILES.indexOf(name[0]) + (Number(name[1]) - 1) * 16;
/** a move as it is written down and kept: "e2e4", "e7e8q" */
export const written = (move: Move): string => (
  nameOf(fromOf(move)) + nameOf(toOf(move)) + (becomesOf(move) ? LETTERS[becomesOf(move)] : '')
);

// every piece on every square, who may castle, which pawn can be taken and whose move it is has a number of its own, and
// those of a position make up its two
const numbers = (seed: number): Int32Array => {
  const rnd = mulberry32(seed);
  return Int32Array.from({ length: 16 * 128 }, () => rnd() * 2 ** 32);
};
const LOW = numbers(1), HIGH = numbers(2);
const TURN = 15 * 128;
function mark(p: Position, at: number): void {
  p.low ^= LOW[at];
  p.high ^= HIGH[at];
}
const markPiece = (p: Position, piece: number, square: number): void => mark(p, (piece + 6) * 128 + square);
const markRights = (p: Position): void => mark(p, 13 * 128 + p.rights);
const markPassed = (p: Position): void => { if (p.passed >= 0) mark(p, 14 * 128 + p.passed); };

function put(p: Position, square: number, piece: number): void {
  p.board[square] = piece;
  markPiece(p, piece, square);
}
function lift(p: Position, square: number): number {
  const piece = p.board[square];
  p.board[square] = 0;
  markPiece(p, piece, square);
  return piece;
}

/** how the pieces stand as a game begins */
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** A position from the line it is written in everywhere (Forsyth's notation). */
export function positionFrom(line: string): Position {
  const [rows, turn, rights, passed, quiet = '0'] = line.split(' ');
  const p: Position = {
    board: new Int8Array(128), turn: turn === 'w' ? 1 : -1, rights: 0, passed: -1, quiet: Number(quiet), kings: [0, 0], low: 0, high: 0,
  };
  rows.split('/').forEach((row, down) => {
    let square = (7 - down) * 16;
    for (const c of row) {
      const kind = LETTERS.indexOf(c.toLowerCase());
      if (kind < 1) { square += Number(c); continue; }
      if (kind === KING) p.kings[c === 'K' ? 0 : 1] = square;
      put(p, square++, c === c.toLowerCase() ? -kind : kind);
    }
  });
  [...'KQkq'].forEach((c, i) => { if (rights.includes(c)) p.rights |= 1 << i; });
  if (passed !== '-') p.passed = squareOf(passed);
  markRights(p);
  markPassed(p);
  if (p.turn < 0) mark(p, TURN);
  return p;
}

export const copyOf = (p: Position): Position => ({ ...p, board: p.board.slice(), kings: [...p.kings] });

const JUMPS = [31, 33, 14, 18, -31, -33, -14, -18], ALONG = [1, -1, 16, -16], ASLANT = [15, 17, -15, -17], ALL_WAYS = [...ALONG, ...ASLANT];
const onBoard = (square: number): boolean => !(square & 0x88);

/** whether a side could take what is on a square */
export function attacked({ board }: Position, square: number, by: 1 | -1): boolean {
  // (a pawn stands behind what it attacks)
  for (const way of [15, 17]) if (onBoard(square - way * by) && board[square - way * by] === PAWN * by) return true;
  for (const jump of JUMPS) if (onBoard(square + jump) && board[square + jump] === KNIGHT * by) return true;
  for (const way of ALL_WAYS) if (onBoard(square + way) && board[square + way] === KING * by) return true;
  for (const [ways, slider] of [[ALONG, ROOK], [ASLANT, BISHOP]] as const) {
    for (const way of ways) {
      let at = square + way;
      while (onBoard(at) && !board[at]) at += way;
      if (onBoard(at) && (board[at] === slider * by || board[at] === QUEEN * by)) return true;
    }
  }
  return false;
}

/** whether the king of a side could be taken */
export const inCheck = (p: Position, side: 1 | -1 = p.turn): boolean => attacked(p, p.kings[side > 0 ? 0 : 1], side > 0 ? -1 : 1);

/** what is no longer allowed once anything has left or come to a square: castling with that king or that rook */
const ENDS: Readonly<Record<number, number>> = { 0x00: 2, 0x04: 3, 0x07: 1, 0x70: 8, 0x74: 12, 0x77: 4 };

/** Every way a piece of whoever's move it is may go, but that some of them may leave their king to be taken (`make` tells).
 *  `taking`: only those that take something, or make a queen. */
export function waysOf(p: Position, taking = false): Move[] {
  const { board, turn, rights, passed } = p, moves: Move[] = [];
  for (let from = 0; from < 128; from = (from + 9) & ~8) {
    const piece = board[from] * turn;
    if (piece <= 0) continue;
    if (piece === PAWN) {
      const on = 16 * turn, last = from + on >> 4 === (turn > 0 ? 7 : 0);
      const go = (to: number) => { if (last) for (const becomes of [QUEEN, KNIGHT, ROOK, BISHOP]) moves.push(moveOf(from, to, becomes)); else moves.push(moveOf(from, to)); };
      for (const to of [from + on - 1, from + on + 1]) if (onBoard(to) && (board[to] * turn < 0 || to === passed)) go(to);
      if (board[from + on] || (taking && !last)) continue;
      go(from + on);
      if (from >> 4 === (turn > 0 ? 1 : 6) && !board[from + 2 * on]) go(from + 2 * on);
      continue;
    }
    const slides = piece >= BISHOP && piece <= QUEEN;
    for (const way of piece === KNIGHT ? JUMPS : piece === BISHOP ? ASLANT : piece === ROOK ? ALONG : ALL_WAYS) {
      for (let to = from + way; onBoard(to); to += way) {
        const there = board[to] * turn;
        if (there < 0 || (!there && !taking)) moves.push(moveOf(from, to));
        if (there || !slides) break;
      }
    }
    if (piece !== KING || taking) continue;
    // castling: nothing between the two, and the king neither in check nor over a square where he would be
    const [near, far] = turn > 0 ? [1, 2] : [4, 8], foe = turn > 0 ? -1 : 1;
    const free = (...ways: number[]) => ways.every((way) => !board[from + way]), safe = (...ways: number[]) => ways.every((way) => !attacked(p, from + way, foe));
    if (rights & near && free(1, 2) && safe(0, 1, 2)) moves.push(moveOf(from, from + 2));
    if (rights & far && free(-1, -2, -3) && safe(0, -1, -2)) moves.push(moveOf(from, from - 2));
  }
  return moves;
}

/** what it takes to take a move back */
export interface Before { move: Move; taken: number; takenAt: number; rights: number; passed: number; quiet: number; low: number; high: number }

/** where the rook of a king stands who castles to a square, and where it goes */
export const rookBeside = (from: number, to: number): [from: number, to: number] => (to > from ? [from + 3, from + 1] : [from - 4, from - 1]);

/** Makes a move. Null, and nothing is changed, if it leaves one's own king to be taken. */
export function make(p: Position, move: Move): Before | null {
  const { board, turn, rights, passed, quiet, low, high } = p, from = fromOf(move), to = toOf(move), becomes = becomesOf(move);
  const kind = Math.abs(board[from]), takenAt = kind === PAWN && to === passed ? to - 16 * turn : to;
  markRights(p);
  markPassed(p);
  const taken = board[takenAt] ? lift(p, takenAt) : 0, before = { move, taken, takenAt, rights, passed, quiet, low, high };
  const piece = lift(p, from);
  put(p, to, becomes ? becomes * turn : piece);
  if (kind === KING) {
    p.kings[turn > 0 ? 0 : 1] = to;
    if (Math.abs(to - from) === 2) { const [rook, there] = rookBeside(from, to); put(p, there, lift(p, rook)); }
  }
  p.rights &= ~((ENDS[from] ?? 0) | (ENDS[to] ?? 0));
  p.passed = -1;
  if (kind === PAWN && Math.abs(to - from) === 32 && [to - 1, to + 1].some((at) => onBoard(at) && board[at] === -PAWN * turn)) p.passed = (from + to) / 2;
  p.quiet = taken || kind === PAWN ? 0 : quiet + 1;
  markRights(p);
  markPassed(p);
  mark(p, TURN);
  p.turn = turn > 0 ? -1 : 1;
  if (!inCheck(p, turn)) return before;
  unmake(p, before);
  return null;
}

/** ...and takes it back */
export function unmake(p: Position, { move, taken, takenAt, rights, passed, quiet, low, high }: Before): void {
  const { board } = p, from = fromOf(move), to = toOf(move), turn = p.turn > 0 ? -1 : 1;
  board[from] = becomesOf(move) ? PAWN * turn : board[to];
  board[to] = 0;
  if (taken) board[takenAt] = taken;
  if (board[from] === KING * turn) {
    p.kings[turn > 0 ? 0 : 1] = from;
    if (Math.abs(to - from) === 2) { const [rook, there] = rookBeside(from, to); board[rook] = board[there]; board[there] = 0; }
  }
  Object.assign(p, { turn, rights, passed, quiet, low, high });
}

/** every move there is */
export const movesOf = (p: Position): Move[] => waysOf(p).filter((move) => {
  const before = make(p, move);
  if (before) unmake(p, before);
  return before;
});
