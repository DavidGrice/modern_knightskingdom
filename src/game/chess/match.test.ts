import { describe, expect, it } from 'vitest';
import { mulberry32, pickWith } from '@/lib/rng';
import { comesAllTheWay, kept, matchFrom, newMatch, play, type Match } from './match';

const at = (match: Match, square: string) => match.men.find((man) => man.at === square)?.id;
const lastOf = ({ deeds }: Match) => deeds[deeds.length - 1];

describe('a match', () => {
  it('begins with sixteen on each side, and white has the first move', () => {
    const match = newMatch();
    expect(match).toMatchObject({ turn: 'white', check: false, end: null, deeds: [] });
    expect(match.men).toHaveLength(32);
    expect(match.men.filter(({ side, kind }) => side === 'black' && kind === 'pawn')).toHaveLength(8);
    expect(match.men.find(({ id }) => id === 'white d1')).toEqual({ id: 'white d1', side: 'white', kind: 'queen', at: 'd1' });
    expect([...match.ways.keys()].sort()).toEqual(['a2', 'b1', 'b2', 'c2', 'd2', 'e2', 'f2', 'g1', 'g2', 'h2']);
    expect(match.ways.get('g1')?.toSorted()).toEqual(['f3', 'h3']);
  });

  it('keeps everybody who they are, wherever they go', () => {
    const match = matchFrom('e2e4 d7d5 e4d5 d8d5 b1c3 d5a5');
    expect(at(match, 'a5')).toBe('black d8');
    expect(at(match, 'c3')).toBe('white b1');
    expect(match.men.filter((man) => man.at === null).map(({ id }) => id)).toEqual(['white e2', 'black d7']);
    expect(match.deeds[3]).toEqual({ move: 'd8d5', who: 'black d8', from: 'd8', to: 'd5', takes: { who: 'white e2', at: 'd5' }, along: null, becomes: null });
  });

  it('has a pawn taken in passing where he stands', () => {
    expect(lastOf(matchFrom('e2e4 a7a6 e4e5 d7d5 e5d6')).takes).toEqual({ who: 'black d7', at: 'd5' });
  });

  it('has the tower come along with a king who castles', () => {
    const match = matchFrom('e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1');
    expect(lastOf(match).along).toEqual({ who: 'white h1', from: 'h1', to: 'f1' });
    expect([at(match, 'g1'), at(match, 'f1')]).toEqual(['white e1', 'white h1']);
  });

  it('makes a queen of a pawn who has come all the way, or what is asked for', () => {
    const free = matchFrom('a2a4 b7b5 a4b5 a7a6 b5a6 b8c6 a6a7 a8b8');
    expect(free.ways.get('a7')?.toSorted()).toEqual(['a8', 'b8']);
    expect([comesAllTheWay(free, 'a7', 'a8'), comesAllTheWay(free, 'b2', 'b3'), comesAllTheWay(free, 'a1', 'a6')]).toEqual([true, false, false]);
    expect(play(free, 'a7a8')!.men.find(({ id }) => id === 'white a2')).toMatchObject({ kind: 'queen', at: 'a8' });
    expect(lastOf(play(free, 'a7b8n')!)).toMatchObject({ becomes: 'knight', takes: { who: 'black a8', at: 'b8' } });
  });

  it('takes no move that is none', () => {
    const match = matchFrom('e2e4 e7e5');
    for (const move of ['e4e5', 'e5e4', 'a1a3', 'e1e3', 'e8e7', '', 'x9y9']) expect(play(match, move)).toBeNull();
  });
});

describe('its end', () => {
  it('is a king who is mated', () => {
    const match = matchFrom('f2f3 e7e5 g2g4 d8h4');
    expect(match).toMatchObject({ check: true, end: { how: 'mate', winner: 'black' } });
    expect(match.ways.size).toBe(0);
    expect(play(match, 'a2a3')).toBeNull();
  });

  it('is one who may not move and is in no danger', () => {
    // (the shortest there is, by Sam Loyd)
    const match = matchFrom('e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6');
    expect(match.end).toEqual({ how: 'stalemate', winner: null });
  });

  it('is the same position for the third time', () => {
    const dance = 'g1f3 g8f6 f3g1 f6g8', twice = matchFrom(`e2e4 e7e5 ${dance}`);
    expect(twice.end).toBeNull();
    expect(matchFrom(`e2e4 e7e5 ${dance} ${dance}`).end).toEqual({ how: 'thrice the same', winner: null });
  });

  it('comes to every match that is played by chance, whichever way, and it can be played again from what is kept', () => {
    const ends = new Set<string>();
    for (let seed = 0; seed < 25; seed++) {
      const rnd = mulberry32(seed);
      let match = newMatch();
      while (!match.end) {
        const from = pickWith(rnd, [...match.ways.keys()]);
        match = play(match, from + pickWith(rnd, match.ways.get(from)!))!;
        // the board and the people say the same
        for (const { side, kind, at: square } of match.men) if (square) expect(at(match, square), `${side} ${kind}`).toBeDefined();
      }
      ends.add(match.end.how);
      const again = matchFrom(kept(match));
      expect([again.men, again.end]).toEqual([match.men, match.end]);
    }
    expect(ends.size).toBeGreaterThanOrEqual(3);
  });
});
