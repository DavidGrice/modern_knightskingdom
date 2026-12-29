import { describe, expect, it } from 'vitest';
import { mulberry32 } from '@/lib/rng';
import { matchFrom, newMatch, play, type Match } from './match';
import { think, worthOf, type Strength } from './opponent';
import { movesOf, positionFrom, START, written, type Position } from './position';

/** a clock that is on by so much whenever it is looked at: so the same is thought of on every machine */
const clock = (by: number) => { let time = 0; return () => (time += by); };
const asked = (p: Position, strength: Strength, seed = 1, by = 100) => {
  const move = think(p, [], strength, { now: clock(by), rnd: mulberry32(seed) });
  return move && written(move);
};

describe('how a position is judged', () => {
  it('is the same for both sides', () => {
    expect(worthOf(positionFrom(START))).toBe(worthOf(positionFrom(START.replace(' w ', ' b '))));
    const [one, other] = ['4k3/2p5/8/3N4/8/8/1P3P2/4K2R w K - 0 1', '4k2r/1p3p2/8/8/3n4/8/2P5/4K3 b k - 0 1'].map((line) => worthOf(positionFrom(line)));
    expect(one).toBe(other);
    expect(one).toBeGreaterThan(700);
  });
});

describe('the opponent', () => {
  it.each([
    ['in one move', '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ['d1d8']],
    ['in two', '2bqkbn1/2pppp2/np2N3/r3P1p1/p2N2B1/5Q2/PPPPPP1P/RNB1K2R w KQ - 0 1', ['f3f7']],
    ['in three', 'r5rk/5p1p/5R2/4B3/8/8/7P/7K w - - 0 1', ['f6a6']],
    ['with a rook that is given away', '2rr3k/pp3pp1/1nnqbN1p/3pN3/2pP4/2P3Q1/PPB4P/R4RK1 w - - 0 1', ['g3g6']],
  ])('mates %s as a knight', (_, line, moves) => { expect(moves).toContain(asked(positionFrom(line), 'knight')); });

  it('takes a queen who stands there for the taking, and does not take a pawn that costs one', () => {
    for (let seed = 0; seed < 5; seed++) {
      for (const strength of ['squire', 'knight'] as const) {
        expect(asked(positionFrom('4k3/8/8/3q4/8/2N5/PP6/4K3 w - - 0 1'), strength, seed)).toBe('c3d5');
        expect(asked(positionFrom('4k3/8/2p5/3p4/8/8/PP1Q4/4K3 w - - 0 1'), strength, seed)).not.toBe('d2d5');
      }
    }
  });

  it('comes to no position a third time while it is winning', () => {
    // white has a queen more, and has gone to and fro: one step more and nobody has won
    const match = matchFrom('e2e4 d7d5 e4d5 g8f6 b1c3 h7h6 d1f3 d8d5 c3d5 g7g6 f3e3 h8h7 e3f3 h7h8 f3e3 h8h7');
    for (let seed = 0; seed < 5; seed++) {
      const move = think(match.position, match.seen, 'squire', { now: clock(100), rnd: mulberry32(seed) })!;
      expect(play(match, written(move))!.end).toBeNull();
      expect(written(move)).not.toBe('e3f3');
    }
  });

  it('has an answer to everything, and none where there is none', () => {
    expect(asked(matchFrom('f2f3 e7e5 g2g4 d8h4').position, 'knight')).toBeNull();
    const rnd = mulberry32(5);
    for (let i = 0; i < 3; i++) {
      let match = newMatch();
      for (let n = 0; n < 60 && !match.end; n++) {
        const move = think(match.position, match.seen, n % 2 ? 'page' : 'squire', { now: clock(400), rnd })!;
        expect(movesOf(match.position)).toContain(move);
        match = play(match, written(move))!;
      }
    }
  });

  it('is the harder to beat the stronger it is', () => {
    const winner = (white: Strength, black: Strength, seed: number, by: number): Strength | null => {
      const rnd = mulberry32(seed), now = clock(by);
      let match: Match = newMatch();
      while (!match.end) match = play(match, written(think(match.position, match.seen, match.turn === 'white' ? white : black, { now, rnd })!))!;
      return match.end.winner && (match.end.winner === 'white' ? white : black);
    };
    for (const seed of [1, 2]) expect([winner('squire', 'page', seed, 100), winner('page', 'squire', seed, 100)]).toEqual(['squire', 'squire']);
    expect(winner('knight', 'squire', 3, 300)).toBe('knight');
  });
});
