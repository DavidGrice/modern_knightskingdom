// The prompt in the court of the living chessboard, and what the store and the board tell each other of the player's game there.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { begin, game } from '@/testing/session';
import { Board, BOARD_AT, living } from '../chess/board';
import { beginGame, isInTheCourt, openBoard } from '../chess/yours';
import { worldEnv } from '../env';
import { playerState } from '../playerState';
import { useSubtitle } from '../subtitles';
import { chessTarget } from './chess';

const HERE = 'queens-gardens', beside = { x: BOARD_AT.x, z: BOARD_AT.z + 14 };
/** steps it for so many seconds, or until `isThere` */
async function goOn(board: Board, seconds: number, isThere: () => boolean = () => false): Promise<void> {
  for (let t = 0; t < seconds && !isThere(); t += 1 / 30) { board.step(1 / 30); await null; }
}
beforeEach(() => {
  vi.stubGlobal('Worker', undefined);
  vi.spyOn(audio, 'playAt').mockImplementation(() => {});
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  Object.assign(worldEnv, { night: 0, rain: 0 });
  begin({ destination: HERE });
  Object.assign(playerState, beside);
  useSubtitle.setState({ line: null });
});
afterEach(() => { living.board?.close(); living.board = null; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the prompt by the living chessboard', () => {
  it('is there in the court as long as the player has a game there, and says whether it is their move', () => {
    const board = living.board = openBoard();
    expect(chessTarget(HERE, beside)).toBeNull();
    beginGame('white', 'page');
    expect(chessTarget(HERE, beside)).toMatchObject({ kind: 'chess', label: 'Look at the chessboard', aside: true, once: true });
    board.isBeginning = false;
    Object.assign(board, { match: new Board(undefined, '').match });
    expect(chessTarget(HERE, beside)).toMatchObject({ label: 'Make your move', aside: false });
    expect(chessTarget('jewel-deeps', beside)).toBeNull();
    expect(chessTarget(HERE, { x: BOARD_AT.x, z: BOARD_AT.z + 30 })).toBeNull();
    living.board = null;
    expect(chessTarget(HERE, beside)).toBeNull();
  });

  it('covers the board and its benches, and not the fountain', () => {
    const at = (x: number, z: number) => isInTheCourt({ x: BOARD_AT.x + x, z: BOARD_AT.z + z });
    expect([at(0, 0), at(-14, 0), at(14, 14), at(0, -14), at(0, 17), at(20, 0), at(0, -20)]).toEqual([true, true, true, true, true, false, false]);
  });
});

describe('the game that is kept', () => {
  it('goes on where the player has left it, on another board', async () => {
    const board = living.board = openBoard();
    beginGame('white', 'page');
    await goOn(board, 120, () => board.isYourMove);
    expect(useSubtitle.getState().line).toEqual({ speaker: 'Old Wystan', text: 'Everybody is in place. You begin!' });
    board.send('e2e4');
    await goOn(board, 40, () => board.isYourMove);
    const { moves } = game().places.chess!;
    expect(moves).toMatch(/^e2e4 [a-h][78][a-h][56]$/);
    const again = openBoard();
    expect([again.yours, again.isYourMove, again.match.deeds.map(({ move }) => move).join(' ')]).toEqual([{ side: 'white', against: 'page' }, true, moves]);
    await goOn(board, 10);
    expect(useSubtitle.getState().line!.text).toBe('Your move.');
  });

  it('is still given up on another board, by night too', async () => {
    game().beginChess('white', 'page');
    game().keepChess('e2e4 e7e5');
    worldEnv.night = 1;
    openBoard().giveUp();
    expect(game().places.chess).toMatchObject({ givenUp: true });
    worldEnv.night = 0;
    const board = openBoard();
    expect(board.isYourMove).toBe(false);
    await goOn(board, 60, () => !board.yours);
    expect([game().places.chess, game().places.beaten]).toEqual([null, []]);
  });

  it('is over for the store when it is over on the board', async () => {
    game().beginChess('white', 'knight');
    game().keepChess('e2e4 e7e5 d1h5 b8c6 f1c4 a7a6');
    const board = openBoard(), gold = game().inventory.gold ?? 0;
    board.send('h5f7');
    await goOn(board, 60, () => !board.yours);
    expect([game().places.chess, game().places.beaten, (game().inventory.gold ?? 0) - gold]).toEqual([null, ['knight'], 100]);
    expect(openBoard().yours).toBeNull();
  });
});
