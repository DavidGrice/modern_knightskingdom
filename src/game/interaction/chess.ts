// The player's game on the living chessboard (chess/yours.ts), for whoever stands in its court: they look at it from above, and
// send their people from there.
import { living } from '@/game/chess/board';
import { isInTheCourt } from '@/game/chess/yours';
import type { Target } from './types';

export function chessTarget(destination: string | null | undefined, at: { x: number; z: number }): Target | null {
  const { board } = living;
  if (destination !== 'queens-gardens' || !board?.yours || !isInTheCourt(at)) return null;
  const { isYourMove } = board;
  return { id: 'chess', kind: 'chess', duration: 0, actionable: true, once: true, label: isYourMove ? 'Make your move' : 'Look at the chessboard', aside: !isYourMove };
}
