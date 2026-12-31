// The player's game against Old Wystan on the living chessboard: what is kept of it, what he says to it, and from where one can
// send the people. The board itself (board.ts) knows nothing of the store.
import { playerState } from '../playerState';
import { useGameStore } from '../store/gameStore';
import { callOut } from '../subtitles';
import { Board, BOARD_AT, living, type Hears } from './board';
import type { Match } from './match';
import type { Strength } from './opponent';
import type { Side } from './position';
import { SIDE, type Spot } from './squares';

export const WYSTAN = 'Old Wystan';
/** he is heard from his bench as far as this (metres) */
const HEARD = 30;

/** what he calls out when it is the player's move */
function callOf({ check, deeds }: Match): string {
  if (!deeds.length) return 'Everybody is in place. You begin!';
  return check ? 'Check! Look after your king.' : 'Your move.';
}

const hears: Hears = {
  played: (moves) => useGameStore.getState().keepChess(moves),
  gaveUp: () => useGameStore.getState().giveUpChess(),
  yourMove: (match) => { if (Math.hypot(playerState.x - BOARD_AT.x, playerState.z - BOARD_AT.z) < HEARD) callOut(WYSTAN, callOf(match)); },
  ended: (winner) => useGameStore.getState().endChess(winner),
};

/** The board as whoever comes finds it: with the player's game, if they have left one there. */
export function openBoard(): Board {
  const { chess } = useGameStore.getState().places;
  return chess ? new Board(undefined, chess.moves, { side: chess.side, against: chess.against }, hears, chess.givenUp) : new Board(undefined, undefined, null, hears);
}

export function beginGame(side: Side, against: Strength): void {
  useGameStore.getState().beginChess(side, against);
  living.board?.begin({ side, against });
}

/** the court of the board, from its middle (metres): so far to each side and to the north, and farther to the south, where one comes in */
const COURT = 5.8 * SIDE, SOUTH = 7 * SIDE;
/** whether somebody stands there, in the world */
export const isInTheCourt = ({ x, z }: Spot): boolean => Math.abs(x - BOARD_AT.x) < COURT && z > BOARD_AT.z - COURT && z < BOARD_AT.z + SOUTH;
