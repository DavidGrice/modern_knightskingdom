// Who sits on the other side of the living chessboard: it looks at what could be played, at what could be answered to that,
// and so on, as far as its time allows, and takes the move that leaves it best off (alpha-beta, a move deeper each time).
//
// It is told how strong it is to play. A page sees what he can take and little more, overlooks a good part even of that, and
// is easily pleased; a squire looks a few moves ahead; a knight thinks for a second or two and plays the best he has found.
// It holds up whatever it runs in for as long as it thinks, so it runs beside the game, in a worker (thinker.ts).
import { pickWith } from '@/lib/rng';
import { keyOf, matchFrom } from './match';
import {
  BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, becomesOf, copyOf, fromOf, inCheck, make, movesOf, toOf, unmake, waysOf, written, type Move, type Position,
} from './position';

export type Strength = 'page' | 'squire' | 'knight';

/** how many moves ahead each looks at the most, for how long (milliseconds), what share of his own moves he overlooks, and
 *  how much worse than the best he has seen a move may be that he still plays (hundredths of a pawn) */
const STRENGTHS: Readonly<Record<Strength, { ahead: number; time: number; overlooks: number; careless: number }>> = {
  page: { ahead: 1, time: 500, overlooks: 0.35, careless: 60 },
  squire: { ahead: 3, time: 1000, overlooks: 0, careless: 25 },
  knight: { ahead: 30, time: 1800, overlooks: 0, careless: 0 },
};

/** what each piece is worth, by its number: hundredths of a pawn */
const WORTH = [0, 100, 320, 335, 500, 950, 0];
/** a king who is mated, and how near to that is one who will be */
const MATE = 30_000, NEAR_MATE = MATE - 1000;
/** it looks on for as long as a king is in check, but no more moves ahead than this */
const DEEPEST = 40;

/** how far a square is from the middle of the board, 0 to 6 */
const OUT = Int8Array.from({ length: 128 }, (_, square) => Math.abs((square & 7) * 2 - 7) + Math.abs((square >> 4) * 2 - 7) - 2 >> 1);

/** How well off whoever's move it is is: what they have, and how well it stands. */
export function worthOf({ board, turn }: Position): number {
  let score = 0, pieces = 0;
  const bishops = [0, 0], pawns = [new Int8Array(10), new Int8Array(10)];
  for (let square = 0; square < 128; square = (square + 9) & ~8) {
    const piece = board[square], kind = Math.abs(piece);
    if (kind >= KNIGHT && kind < KING) pieces += WORTH[kind];
    if (kind === PAWN) pawns[piece > 0 ? 0 : 1][(square & 7) + 1]++;
  }
  // 1 with everything on the board, 0 with none but pawns and kings left
  const full = Math.min(1, pieces / 5500);
  for (let square = 0; square < 128; square = (square + 9) & ~8) {
    const piece = board[square];
    if (!piece) continue;
    const kind = Math.abs(piece), side = piece > 0 ? 0 : 1, file = (square & 7) + 1, row = side ? 7 - (square >> 4) : square >> 4, out = OUT[square];
    let good = WORTH[kind];
    if (kind === PAWN) {
      const own = pawns[side], alone = !own[file - 1] && !own[file + 1], inWay = pawns[1 - side][file - 1] + pawns[1 - side][file] + pawns[1 - side][file + 1];
      good += row * (4 + 6 * (1 - full)) + (file > 3 && file < 6 ? row * 5 : 0) - (own[file] > 1 ? 12 : 0) - (alone ? 14 : 0);
      if (!inWay) good += row * row * (3 - full);
    } else if (kind === KNIGHT) good += 24 - 11 * out - (row ? 0 : 8);
    else if (kind === BISHOP) { good += 12 - 5 * out - (row ? 0 : 10); if (bishops[side]++) good += 30; }
    else if (kind === ROOK) good += (row === 6 ? 20 : 0) + (pawns[side][file] ? 0 : pawns[1 - side][file] ? 10 : 20);
    else if (kind === QUEEN) good += 4 - 2 * out;
    // a king keeps to his corner as long as there is much to fear, and comes out when there is not
    else {
      const hides = row ? -30 * row : [0, 20, 34, 6, -8, -8, 6, 34, 20][file] + 12 * Math.min(2, [file - 1, file, file + 1].filter((f) => pawns[side][f]).length);
      good += hides * full + (30 - 14 * out) * (1 - full);
    }
    score += side ? -good : good;
  }
  return Math.round(score) * turn + 10;
}

/** what has been found out about a position, and how: exactly, at least, or at the most so good */
interface Known { high: number; ahead: number; score: number; is: 'exact' | 'least' | 'most'; best: Move }

/** thrown when time is up, in the middle of looking */
const TIME_UP = Symbol('time is up');

export interface Thinking {
  /** the time (milliseconds), and chance, from 0 to 1 */
  now: () => number;
  rnd: () => number;
}

/** The move somebody of that strength plays there; null if there is none. `seen`: the positions there have been, which it
 *  will not come back to if it is well off. */
export function think(from: Position, seen: readonly string[], strength: Strength, { now, rnd }: Thinking): Move | null {
  const { ahead, time, overlooks, careless } = STRENGTHS[strength], until = now() + time;
  const p = copyOf(from), found = new Map<number, Known>(), been = new Set(seen), line: string[] = [];
  /** moves that were too good for the other side to allow, by how deep they were found: worth trying again */
  const good: Move[][] = [], often = new Map<Move, number>();
  let looked = 0;

  const order = (moves: Move[], first: Move, deep: number): Move[] => {
    const rank = (move: Move) => {
      if (move === first) return 1e9;
      const taken = Math.abs(p.board[toOf(move)]);
      if (taken || becomesOf(move)) return 1e6 + 10 * WORTH[taken] + WORTH[becomesOf(move)] - Math.abs(p.board[fromOf(move)]);
      return good[deep]?.includes(move) ? 1e5 : often.get(move) ?? 0;
    };
    return moves.map((move) => ({ move, by: rank(move) })).sort((a, b) => b.by - a.by).map(({ move }) => move);
  };

  /** how well off whoever's move it is is once nothing more is taken: a queen that is lost next move is no queen */
  const settle = (least: number, most: number): number => {
    if (!(++looked & 1023) && now() > until) throw TIME_UP;
    const standing = worthOf(p);
    if (standing >= most) return standing;
    let best = standing;
    for (const move of order(waysOf(p, true), 0, 0)) {
      if (standing + WORTH[Math.abs(p.board[toOf(move)])] + 200 < least && !becomesOf(move)) continue;
      const before = make(p, move);
      if (!before) continue;
      const score = -settle(-most, -Math.max(least, best));
      unmake(p, before);
      if (score > best) best = score;
      if (best >= most) break;
    }
    return best;
  };

  /** how well off whoever's move it is is, looking so many moves further; no more exactly than that it is less than `least`
   *  or as much as `most`. `deep`: how many moves have been tried on the way here. */
  const look = (left: number, least: number, most: number, deep: number): number => {
    if (!(++looked & 1023) && now() > until) throw TIME_UP;
    const key = keyOf(p);
    if (p.quiet >= 100 || been.has(key) || line.includes(key)) return 0;
    const check = inCheck(p), on = check && deep < DEEPEST ? left + 1 : left;
    if (on <= 0) return settle(least, most);
    const known = found.get(p.low), told = known?.high === p.high ? known : undefined;
    if (told && told.ahead >= on && (told.is === 'exact' || (told.is === 'least' ? told.score >= most : told.score <= least))) return told.score;
    let best = -Infinity, bestMove = 0;
    line.push(key);
    for (const move of order(waysOf(p), told?.best ?? 0, deep)) {
      const before = make(p, move);
      if (!before) continue;
      // the first is thought to be the best: of the others it is only asked whether they are any better, until one is
      const floor = Math.max(least, best);
      let score = bestMove ? -look(on - 1, -floor - 1, -floor, deep + 1) : 0;
      if (!bestMove || (score > floor && score < most)) score = -look(on - 1, -most, -floor, deep + 1);
      unmake(p, before);
      if (score > best) { best = score; bestMove = move; }
      if (best < most) continue;
      if (!before.taken) {
        good[deep] = [move, ...(good[deep] ?? [])].slice(0, 2);
        often.set(move, (often.get(move) ?? 0) + on * on);
      }
      break;
    }
    line.pop();
    if (!bestMove) return check ? deep - MATE : 0;
    found.set(p.low, { high: p.high, ahead: on, score: best, is: best >= most ? 'least' : best > least ? 'exact' : 'most', best: bestMove });
    return best;
  };

  // (the same moves in the same order would be the same game every time)
  let moves = movesOf(p).map((move) => ({ move, score: 0, by: rnd() })).sort((a, b) => a.by - b.by);
  moves = moves.slice(0, Math.max(1, Math.ceil(moves.length * (1 - overlooks))));
  if (!moves.length) return null;
  try {
    for (let far = 1; far <= ahead && moves.length > 1 && Math.abs(moves[0].score) < NEAR_MATE; far++) {
      let best = -Infinity;
      const tried = moves.map((one) => {
        const before = make(p, one.move)!, score = -look(far - 1, -Infinity, careless + 1 - best, 1);
        unmake(p, before);
        best = Math.max(best, score);
        return { ...one, score };
      });
      moves = tried.sort((a, b) => b.score - a.score);
    }
  } catch (up) { if (up !== TIME_UP) throw up; } // (what has been looked at as far as the others counts)
  return pickWith(rnd, moves.filter(({ score }) => score >= moves[0].score - careless)).move;
}

/** What somebody so strong plays after these moves, as it is written down (match.ts's `kept`); null if there is nothing to play. */
export function answerTo(moves: string, strength: Strength): string | null {
  const { position, seen, end } = matchFrom(moves), move = end ? null : think(position, seen, strength, { now: () => performance.now(), rnd: Math.random });
  return move === null ? null : written(move);
}
