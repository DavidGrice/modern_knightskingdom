// The living chessboard as it goes on by itself: whoever stands on it stands where the match has them, nobody fights a queen, all of
// them sleep by night, and nobody walks through the player.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { mulberry32 } from '@/lib/rng';
import { worldEnv } from '../env';
import { playerState } from '../playerState';
import { useSubtitle } from '../subtitles';
import type { Actor } from './acting';
import { Board, BOARD_AT } from './board';
import { kept, type Match } from './match';
import { answerTo } from './opponent';
import { DRESSES } from './people';
import { kindAtHome, standsAt } from './scenes';
import { homeOf, middleOf, SIDE } from './squares';
import type { Thinker } from './thinker';

const DT = 1 / 30;
/** plays what is written down there, and thinks for itself once that is over */
const plays = (line = ''): Thinker => {
  const moves = line.split(' ').filter(Boolean);
  return { ask: async (so, strength) => moves[so ? so.split(' ').length : 0] ?? answerTo(so, strength), hurry: () => {}, close: () => {} };
};
/** steps the board for so many seconds, or until `isThere` says so; how long that took */
async function goOn(board: Board, seconds: number, isThere: () => boolean = () => false, each: () => void = () => {}): Promise<number> {
  for (let t = 0; t < seconds; t += DT) {
    board.step(DT);
    each();
    if (isThere()) return t;
    await null; // (a thinker has thought)
  }
  return seconds;
}
const has = (move: string) => ({ match }: Board): boolean => match.deeds.at(-1)?.move === move;
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const puts = (at: { x: number; z: number }) => Object.assign(playerState, { x: BOARD_AT.x + at.x, z: BOARD_AT.z + at.z });

const sounds: string[] = [];
beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(5));
  sounds.length = 0;
  vi.spyOn(audio, 'playAt').mockImplementation((name) => { sounds.push(name); });
  Object.assign(worldEnv, { night: 0, rain: 0 });
  puts({ x: 0, z: 60 });
  useSubtitle.setState({ line: null });
});
afterEach(() => { vi.restoreAllMocks(); });

/** where somebody of a match should be, and is not */
const astray = (board: Board, match: Match): string[] => match.men
  .filter(({ id, at }) => at && far(board.actor(id), standsAt(id, at)) > 0.01).map(({ id, at }) => `${id} is not on ${at}`);

describe('the game that goes on there', () => {
  it('has everybody on their square before the next moves, for game after game', async () => {
    const board = new Board(plays()), close = new Set<string>();
    let was = board.match, games = 0, taken = 0;
    await goOn(board, 1500, () => games === 3, () => {
      const { match } = board;
      if (match !== was) {
        if (match.deeds.length > was.deeds.length) expect(astray(board, was)).toEqual([]);
        else games++;
        taken += match.deeds.at(-1)?.takes ? 1 : 0;
        was = match;
      }
      // (all at once on their way home, some do brush past each other)
      if (!board.over) board.actors.forEach((a, i) => board.actors.slice(0, i).forEach((b) => { if (far(a, b) < 0.5) close.add(`${a.who} and ${b.who} in one spot`); }));
      for (const { who, x, z, up, back, aside } of board.actors) if (![x, z, up, back, aside].every(Number.isFinite)) expect.fail(`${who} is nowhere`);
    });
    expect(games).toBe(3);
    expect(taken).toBeGreaterThan(15);
    expect([...close]).toEqual([]);
    // the last of those games is over, and all are back where they started, in the clothes they came in
    expect(astray(board, board.match)).toEqual([]);
    for (const { who, dress } of board.actors) expect(dress, who).toBe(DRESSES[who.startsWith('white') ? 'white' : 'black'][kindAtHome(homeOf(who))]);
  }, 60_000);

  it('goes on from where it has begun: those who were taken stand beside the board', () => {
    const board = new Board(plays(), 'e2e4 d7d5 e4d5 d8d5');
    expect(kept(board.match)).toBe('e2e4 d7d5 e4d5 d8d5');
    expect(astray(board, board.match)).toEqual([]);
    for (const who of ['white e2', 'black d7']) expect(Math.abs(board.actor(who).x), who).toBeGreaterThan(4 * SIDE + 1);
  });
});

describe('a move', () => {
  /** plays `line` and gives back the board as its last move begins */
  async function begins(line: string): Promise<Board> {
    const moves = line.split(' '), last = moves.pop()!, board = new Board(plays(line), moves.join(' '));
    expect(await goOn(board, 20, () => has(last)(board))).toBeLessThan(20);
    return board;
  }
  const settles = (board: Board, a: Actor, square: string) => goOn(board, 40, () => far(a, middleOf(square)) < 0.01 && !a.going && a.up === 0);

  it('brings a pawn down with a clash, and he gets up and looks on', async () => {
    const board = await begins('e2e4 d7d5 e4d5'), taken = board.actor('black d7');
    expect(await settles(board, board.actor('white e2'), 'd5')).toBeLessThan(12);
    expect(sounds).toEqual(expect.arrayContaining(['sword_swish', 'brick_collide', 'thud']));
    expect(await goOn(board, 30, () => far(taken, standsAt(taken.who, null)) < 0.01)).toBeLessThan(30);
  });

  it('sends a rider over whoever stands in his way, and past nobody at the height of a man', async () => {
    const board = await begins('g1f3'), rider = board.actor('white g1');
    let highest = 0;
    const others = board.actors.filter((a) => a !== rider);
    expect(await goOn(board, 10, () => far(rider, middleOf('f3')) < 0.01 && rider.up === 0, () => {
      highest = Math.max(highest, rider.up);
      for (const other of others) if (far(rider, other) < 1 && rider.up < 1.7) expect.fail(`${rider.who} rides over ${other.who}`);
    })).toBeLessThan(10);
    expect(highest).toBeGreaterThan(2);
  });

  it('does without a leap where there is room to ride', async () => {
    const board = await begins('g1f3 a7a6 f3e5'), rider = board.actor('white g1');
    let highest = 0;
    await goOn(board, 10, () => far(rider, middleOf('e5')) < 0.01, () => { highest = Math.max(highest, rider.up); });
    expect(far(rider, middleOf('e5'))).toBeLessThan(0.01);
    expect(highest).toBe(0);
  });

  it('strikes no queen, and lets no queen strike: she waves, and one bows', async () => {
    const board = await begins('e2e4 d7d5 e4d5 d8d5'), queen = board.actor('black d8'), pawn = board.actor('white e2'), seen = new Set<string>();
    await goOn(board, 12, () => far(queen, middleOf('d5')) < 0.01, () => { seen.add(queen.play.clip); seen.add(pawn.play.clip); });
    expect(seen).toContain('anim_r_regalwave');
    expect(seen).toContain('anim_r_acknowledge');
    expect(sounds).not.toContain('sword_swish');
    expect([...seen].filter((clip) => /fall|flying|swish/.test(clip))).toEqual([]);
  });

  it('has the tower come round behind the others as the king castles', async () => {
    const board = await begins('e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1'), [king, tower] = [board.actor('white e1'), board.actor('white h1')];
    let past = Infinity;
    expect(await goOn(board, 25, () => far(tower, middleOf('f1')) < 0.01 && tower.up === 0, () => { past = Math.min(past, far(king, tower)); })).toBeLessThan(25);
    expect(far(king, middleOf('g1'))).toBeLessThan(0.01);
    expect(past).toBeGreaterThan(1.4);
  });

  it('makes a queen of a pawn who has come all the way', async () => {
    const board = await begins('a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6 b7a8q'), pawn = board.actor('white a2');
    expect(pawn.dress).toBe(DRESSES.white.pawn);
    await goOn(board, 30, () => pawn.dress === DRESSES.white.queen);
    expect(pawn.dress).toBe(DRESSES.white.queen);
    expect(far(pawn, middleOf('a8'))).toBeLessThan(0.01);
  });

  it('takes a pawn in passing where he stands, and goes on to where he passed', async () => {
    const board = await begins('e2e4 a7a6 e4e5 d7d5 e5d6'), pawn = board.actor('white e2'), taken = board.actor('black d7');
    let near = Infinity;
    await settles(board, pawn, 'd6');
    near = Math.min(near, far(taken, middleOf('d6')));
    expect(far(pawn, middleOf('d6'))).toBeLessThan(0.01);
    expect(near).toBeGreaterThan(1.4);
  });

  it('that mates is the end: the king lies down, the others are glad, and they begin anew', async () => {
    const board = await begins('f2f3 e7e5 g2g4 d8h4'), king = board.actor('white e1'), seen = new Set<string>();
    expect(board.over).toBeNull();
    await goOn(board, 30, () => sounds.includes('horn'), () => seen.add(king.play.clip));
    expect(seen).toContain('anim_g_fallbackward');
    expect(board.over).toEqual({ winner: 'black' });
    await goOn(board, 90, () => !board.over);
    expect(board.match.deeds).toEqual([]);
    expect(astray(board, board.match)).toEqual([]);
  });
});

describe('a thinker who never answers', () => {
  it('is told to make haste', async () => {
    const hurry = vi.fn(), board = new Board({ ask: () => new Promise(() => {}), hurry, close: () => {} }, '');
    await goOn(board, 8);
    expect(hurry).not.toHaveBeenCalled();
    await goOn(board, 6);
    expect(hurry).toHaveBeenCalled();
  });
});

describe('by night', () => {
  it('a move that was thought of as night fell is still walked, and only then do they sleep', async () => {
    const board = new Board(plays('e2e4 e7e5'), ''), pawn = board.actor('white e2');
    expect(await goOn(board, 5, () => has('e2e4')(board))).toBeLessThan(5);
    worldEnv.night = 1;
    expect(far(pawn, middleOf('e2'))).toBeLessThan(0.01);
    await goOn(board, 60, () => board.actors.every(({ asleep }) => asleep));
    expect(astray(board, board.match)).toEqual([]);
    expect(far(pawn, middleOf('e4'))).toBeLessThan(0.01);
  });

  it('they sit down where they stand and sleep, and go on in the morning', async () => {
    const board = new Board(plays());
    await goOn(board, 5);
    worldEnv.night = 1;
    await goOn(board, 60, () => board.actors.every(({ asleep }) => asleep));
    await goOn(board, 3);
    const { match } = board, stood = board.actors.map(({ x, z }) => ({ x, z }));
    expect(astray(board, match)).toEqual([]);
    for (const a of board.actors) expect(a.up, a.who).toBeCloseTo(-a.sinks);
    await goOn(board, 30);
    expect(board.match).toBe(match);
    expect(board.actors.map(({ x, z }) => ({ x, z }))).toEqual(stood);
    worldEnv.night = 0;
    await goOn(board, 60, () => board.match !== match);
    expect(board.match.deeds.length).toBe(match.deeds.length + 1);
    expect(board.actors.filter(({ asleep, up }) => asleep || up < 0)).toEqual([]);
  });

  it('whoever comes finds them asleep already', () => {
    worldEnv.night = 1;
    const board = new Board(plays());
    board.step(DT);
    expect(board.actors.every(({ asleep, up, sinks }) => asleep && Math.abs(up + sinks) < 1e-9)).toBe(true);
  });
});

describe('a rider at a charge', () => {
  it('strikes nobody from afar whom he cannot get to, and does so once the player has made way', async () => {
    const board = new Board(plays('e2e4 a7a6 b1c3 a6a5 c3d5 a5a4 d5e7'), 'e2e4 a7a6 b1c3 a6a5 c3d5 a5a4'), rider = board.actor('white b1'), pawn = board.actor('black e7');
    puts({ x: (middleOf('d5').x + middleOf('e7').x) / 2, z: (middleOf('d5').z + middleOf('e7').z) / 2 });
    expect(await goOn(board, 10, () => has('d5e7')(board))).toBeLessThan(10);
    let struckFrom = 0;
    await goOn(board, 15, undefined, () => { if (/fall|flying/.test(pawn.play.clip)) expect.fail('he is struck from afar'); });
    puts({ x: 0, z: 60 });
    expect(await goOn(board, 20, () => far(rider, middleOf('e7')) < 0.01 && !rider.going, () => {
      if (!struckFrom && /fall|flying/.test(pawn.play.clip)) struckFrom = far(rider, middleOf('e7'));
    })).toBeLessThan(20);
    expect(struckFrom).toBeGreaterThan(0);
    expect(struckFrom).toBeLessThan(3.5);
  });
});

describe('whoever is taken', () => {
  it('does not walk through the one who has taken them, whichever way that one came', async () => {
    // (each from where the other leaves by: a queen takes, a bishop takes a queen, a king does)
    for (const [begun, move] of [
      ['e2e4 b7b6 d1g4 c8a6 g4d7 e8d7 a2a3 a6c4 f1c4 a7a6 c4a6', 'a8a6'],
      ['d2d4 e7e5 c2c3 d8f6 b2b3 a7a6 c1b2 a6a5 c3c4 a5a4 d4d5 b7b6', 'b2e5'],
      ['b2b3 e7e5 c1b2 d8f6 a2a3 a7a6', 'b2e5'],
      ['e2e4 d7d5 d1g4 d5d4 g4c8', 'd8c8'],
      ['d2d4 e7e5 b2b3 d8f6 c1b2 a7a6 d4e5 a6a5 e5f6', 'g8f6'],
    ] as const) {
      const board = new Board(plays(`${begun} ${move}`), begun);
      expect(await goOn(board, 10, () => has(move)(board)), move).toBeLessThan(10);
      const { who, takes } = board.match.deeds.at(-1)!, a = board.actor(who), b = board.actor(takes!.who);
      let nearest = Infinity;
      await goOn(board, 20, undefined, () => { if (b.up < 0.5) nearest = Math.min(nearest, far(a, b)); });
      expect(nearest, `${begun} ${move}`).toBeGreaterThan(0.9);
    }
  });
});

describe('those who go home', () => {
  it('do not begin to walk over and over again', async () => {
    const board = new Board(plays('f2f3 e7e5 g2g4 d8h4'), 'f2f3 e7e5 g2g4'), begun = new Map<string, number>();
    let last = board.actors.map(({ play }) => play);
    await goOn(board, 10, () => !!board.over);
    await goOn(board, 90, () => !board.over, () => {
      board.actors.forEach(({ who, play }, i) => { if (play.clip.includes('walk') && play !== last[i]) begun.set(who, (begun.get(who) ?? 0) + 1); });
      last = board.actors.map(({ play }) => play);
    });
    expect(board.over).toBeNull();
    expect(Math.max(0, ...begun.values())).toBeLessThan(8);
  });
});

describe('the player', () => {
  it('stops nobody for good who stands still beside the board: they go round, and ask no more than three times', async () => {
    const asked = vi.spyOn(useSubtitle, 'setState');
    for (const [x, z] of [[0, -12.65], [0, 13.2], [13.8, 3], [12.3, -5], [-8, -13], [-12.8, 12.8]]) {
      vi.spyOn(Math, 'random').mockImplementation(mulberry32(9));
      const board = new Board(plays('e2e4 e7e5 d1h5 b8c6 f1c4 a7a6 h5f7'), 'e2e4 e7e5 d1h5 b8c6 f1c4 a7a6');
      puts({ x, z });
      let nearest = Infinity;
      const { match } = board;
      const each = () => { for (const a of board.actors) if (a.going) nearest = Math.min(nearest, far(a, { x, z }) - a.room); };
      await goOn(board, 600, () => board.match.deeds.length === 0 && !board.over, each);
      expect(board.match, `${x}, ${z}`).not.toBe(match);
      expect(board.match.deeds, `${x}, ${z}`).toEqual([]);
      expect(astray(board, board.match), `${x}, ${z}`).toEqual([]);
      expect(nearest, `${x}, ${z}`).toBeGreaterThan(0.4);
    }
    expect(asked.mock.calls.length).toBeLessThanOrEqual(6 * 3);
  }, 60_000);

  it('is not leapt upon who steps there as the other makes way', async () => {
    const begun = 'g1f3 b8c6 e2e3 a7a6 b2b3 b7b6 a2a3 c6d4', board = new Board(plays(`${begun} f3d4`), begun), rider = board.actor('white g1'), other = board.actor('black b8');
    await goOn(board, 20, () => has('f3d4')(board) && far(other, middleOf('d4')) > 1.6);
    puts(middleOf('d4'));
    await goOn(board, 8);
    expect(far(rider, middleOf('d4'))).toBeGreaterThan(1);
    puts({ x: 0, z: 60 });
    expect(await goOn(board, 10, () => far(rider, middleOf('d4')) < 0.01)).toBeLessThan(10);
  });

  it('is asked to step aside by whom he is in the way of, and nobody walks through him', async () => {
    const board = new Board(plays('e2e4'), ''), pawn = board.actor('white e2');
    puts(middleOf('e4'));
    let nearest = Infinity;
    await goOn(board, 15, undefined, () => { nearest = Math.min(nearest, far(pawn, middleOf('e4'))); });
    expect(nearest).toBeGreaterThan(0.8);
    expect(useSubtitle.getState().line?.speaker).toBe('Jory');
    puts({ x: 0, z: 60 });
    expect(await goOn(board, 5, () => far(pawn, middleOf('e4')) < 0.01)).toBeLessThan(5);
  });

  it('is not leapt upon', async () => {
    const board = new Board(plays('g1f3'), ''), rider = board.actor('white g1');
    puts(middleOf('f3'));
    await goOn(board, 12);
    expect(rider.up).toBe(0);
    expect(far(rider, middleOf('g1'))).toBeLessThan(0.01);
    puts({ x: 0, z: 60 });
    expect(await goOn(board, 6, () => far(rider, middleOf('f3')) < 0.01 && rider.up === 0)).toBeLessThan(6);
  });
});
