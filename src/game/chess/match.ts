// A game of chess on the living board: who stands where, what each move did, and how it ends.
//
// The pieces are people here. So each of them is somebody from the first move to the last, called by the square they
// started from ("white e2"), and a pawn who has come all the way is the same man in finer clothes. The board is drawn from
// that, and every move says what there is to be seen of it: who goes where, who falls to them, and whose tower comes along.
//
// All that is kept of a match is its moves, as they are written down ("e2e4 e7e5"): it is played again from those.
import {
  BISHOP, KINDS, KNIGHT, PAWN, START, becomesOf, copyOf, fromOf, inCheck, make, movesOf, nameOf, positionFrom, rookBeside, squareOf, toOf,
  written, type Kind, type Move, type Position, type Side,
} from './position';

export interface Man {
  /** the side they are on, and the square they started from: "white e2" */
  readonly id: string;
  readonly side: Side;
  readonly kind: Kind;
  /** where they stand: "e4", or null if they have been taken */
  readonly at: string | null;
}

/** what there is to be seen of a move */
export interface Deed {
  /** as it is written down: "e2e4" */
  readonly move: string;
  readonly who: string;
  readonly from: string;
  readonly to: string;
  /** whom they take, and where he stands: beside where they go, if a pawn is taken in passing */
  readonly takes: { readonly who: string; readonly at: string } | null;
  /** the tower that comes along as the king castles */
  readonly along: { readonly who: string; readonly from: string; readonly to: string } | null;
  /** what a pawn has become */
  readonly becomes: Kind | null;
}

/** How a match has ended: a king who is taken next and cannot help it, one who may not move and is in no danger, too few
 *  left to win with, the same position for the third time, or fifty moves of each side with nothing done. */
export type Ending = 'mate' | 'stalemate' | 'too few' | 'thrice the same' | 'fifty moves';

export interface Match {
  readonly deeds: readonly Deed[];
  readonly men: readonly Man[];
  readonly turn: Side;
  /** whether the king of whoever's move it is is attacked */
  readonly check: boolean;
  /** ...and where each of them may go: from which square to which */
  readonly ways: ReadonlyMap<string, readonly string[]>;
  readonly end: { readonly how: Ending; readonly winner: Side | null } | null;
  /** how it all stands, for whoever thinks about it: to be copied before anything is tried on it */
  readonly position: Position;
  /** every position there has been that can still come back */
  readonly seen: readonly string[];
}

const sideOf = (turn: number): Side => (turn > 0 ? 'white' : 'black');
/** a position in the list of those there have been */
export const keyOf = ({ low, high }: Position): string => `${low} ${high}`;

/** whether nobody could be mated any more: two kings, and with one of them no more than a knight or a bishop, or bishops
 *  that all go over squares of one colour */
function tooFew({ board }: Position): boolean {
  const left = Array.from(board, (piece, square) => ({ kind: Math.abs(piece), light: ((square >> 4) + square) & 1 }))
    .filter(({ kind }) => kind && kind !== KINDS.length);
  return left.every(({ kind }) => kind === BISHOP) && new Set(left.map(({ light }) => light)).size < 2
    || (left.length === 1 && left[0].kind === KNIGHT);
}

function matchAt(position: Position, men: readonly Man[], deeds: readonly Deed[], before: readonly string[]): Match {
  const moves = movesOf(position), check = inCheck(position), ways = new Map<string, string[]>(), key = keyOf(position), seen = [...before, key];
  for (const move of moves) {
    const from = nameOf(fromOf(move)), to = nameOf(toOf(move)), known = ways.get(from) ?? [];
    if (!known.includes(to)) ways.set(from, [...known, to]);
  }
  const how: Ending | null = !moves.length ? (check ? 'mate' : 'stalemate')
    : tooFew(position) ? 'too few'
      : seen.filter((one) => one === key).length >= 3 ? 'thrice the same'
        : position.quiet >= 100 ? 'fifty moves' : null;
  const end = how && { how, winner: how === 'mate' ? sideOf(-position.turn) : null };
  return { deeds, men, turn: sideOf(position.turn), check, ways: end ? new Map() : ways, end, position, seen };
}

/** A match before its first move. */
export function newMatch(): Match {
  const position = positionFrom(START), men: Man[] = [];
  position.board.forEach((piece, square) => {
    if (!piece) return;
    const side = sideOf(piece), at = nameOf(square);
    men.push({ id: `${side} ${at}`, side, kind: KINDS[Math.abs(piece) - 1], at });
  });
  return matchAt(position, men, [], []);
}

/** The match after a move, as it is written down; a pawn that comes all the way is a queen if nothing else is said. Null if
 *  that is no move here. */
export function play(match: Match, asked: string): Match | null {
  if (match.end) return null;
  const move: Move | undefined = movesOf(match.position).find((one) => written(one) === asked || written(one) === `${asked}q`);
  if (move === undefined) return null;
  const position = copyOf(match.position), [from, to, becomes] = [nameOf(fromOf(move)), nameOf(toOf(move)), becomesOf(move)];
  const { taken, takenAt } = make(position, move)!;
  const on = (square: string) => match.men.find(({ at }) => at === square)!;
  const mover = on(from), castles = mover.kind === 'king' && Math.abs(toOf(move) - fromOf(move)) === 2;
  const [rookFrom, rookTo] = castles ? rookBeside(fromOf(move), toOf(move)).map(nameOf) : [];
  const deed: Deed = {
    move: written(move), who: mover.id, from, to,
    takes: taken ? { who: on(nameOf(takenAt)).id, at: nameOf(takenAt) } : null,
    along: castles ? { who: on(rookFrom).id, from: rookFrom, to: rookTo } : null,
    becomes: becomes ? KINDS[becomes - 1] : null,
  };
  const men = match.men.map((man): Man => (
    man === mover ? { ...man, at: to, kind: deed.becomes ?? man.kind }
      : man.id === deed.takes?.who ? { ...man, at: null }
        : man.id === deed.along?.who ? { ...man, at: rookTo } : man
  ));
  // nothing from before a pawn moved or somebody was taken can come back
  return matchAt(position, men, [...match.deeds, deed], position.quiet ? match.seen : []);
}

/** whether it is a pawn who goes there, and he has come all the way: then he may be asked what to become */
export const comesAllTheWay = ({ position: { board } }: Match, from: string, to: string): boolean => (
  Math.abs(board[squareOf(from)]) === PAWN && (to[1] === '8' || to[1] === '1')
);

/** what is kept of a match */
export const kept = ({ deeds }: Match): string => deeds.map(({ move }) => move).join(' ');

/** ...and the match again. What cannot be read of it is left out, and all that came after. */
export function matchFrom(moves: string): Match {
  let match = newMatch();
  for (const move of moves.split(' ')) {
    const next = play(match, move);
    if (!next) break;
    match = next;
  }
  return match;
}
