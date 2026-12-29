import { describe, expect, it } from 'vitest';
import { copyOf, inCheck, make, movesOf, positionFrom, START, unmake, waysOf, written, type Position } from './position';

/** How many positions there are so many moves from here: the test every chess program is put to, for the numbers are known
 *  (chessprogramming.org, "Perft Results"), and one rule that is a little wrong shows in them. */
function count(p: Position, deep: number): number {
  let all = 0;
  for (const move of waysOf(p)) {
    const before = make(p, move);
    if (!before) continue;
    all += deep > 1 ? count(p, deep - 1) : 1;
    unmake(p, before);
  }
  return all;
}

describe('the rules of chess', () => {
  it.each([
    ['as a game begins', START, [20, 400, 8902, 197281]],
    ['with everything there is to go wrong', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['with pawns taken in passing before a king', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['with castling and pawns that become more', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['...and from the other side', 'r2q1rk1/pP1p2pp/Q4n2/bbp1p3/Np6/1B3NBn/pPPP1PPP/R3K2R b KQ - 0 1', [6, 264, 9467]],
    ['with a knight in the corner', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
    ['in the middle of a game', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
  ])('allow as many moves as there are, %s', (_, line, counts) => {
    const p = positionFrom(line);
    expect(counts.map((_all, i) => count(p, i + 1))).toEqual(counts);
  });

  it('leave a position as it was once a move is taken back', () => {
    const p = positionFrom('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), was = copyOf(p);
    for (const move of movesOf(p)) {
      unmake(p, make(p, move)!);
      expect(p).toEqual(was);
    }
  });

  it('know a position again, by whatever moves it has come', () => {
    const after = (...moves: string[]) => {
      const p = positionFrom(START);
      for (const move of moves) make(p, movesOf(p).find((one) => written(one) === move)!);
      return [p.low, p.high];
    };
    const start = after();
    expect(after('g1f3', 'g8f6', 'f3g1', 'f6g8')).toEqual(start);
    expect(after('g1f3', 'g8f6', 'b1c3', 'b8c6')).toEqual(after('b1c3', 'b8c6', 'g1f3', 'g8f6'));
    expect(after('e2e4', 'e7e5')).toEqual(after('e2e3', 'e7e6', 'e3e4', 'e6e5')); // no pawn can take one in passing here
    // a king who has moved and is back may castle no more, so that is another position
    expect(after('e2e4', 'e7e5', 'e1e2', 'e8e7', 'e2e1', 'e7e8')).not.toEqual(after('e2e4', 'e7e5'));
    expect(after('g1f3')).not.toEqual(after('g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'b8c6'));
  });

  it('tell a king who could be taken', () => {
    expect(inCheck(positionFrom('4k3/8/8/8/7b/8/8/4K3 w - - 0 1'))).toBe(true);
    expect(inCheck(positionFrom('4k3/8/8/8/7b/8/5P2/4K3 w - - 0 1'))).toBe(false);
  });
});
