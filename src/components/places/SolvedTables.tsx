'use client';
// The stone tables of the First Builders' Field whose riddles the player has solved: the bricks lie on them as they belong.
import { useMemo } from 'react';
import { BRICKS } from '@/game/brickwork/lay';
import type { Brick } from '@/game/data/builds';
import { useGameStore } from '@/game/store/gameStore';
import { cornerOf, TABLE_HIGH, TABLES } from '@/game/wilds/field/plan';
import { answerTo, HUES, RIDDLE_BY_ID, sizeLaid, type RiddleId } from '@/game/wilds/field/riddles';
import { memoEach } from '@/lib/memo';
import Brickwork from '../world/Brickwork';

/** a solved riddle's bricks, on its table */
export const answerOn = memoEach((id: RiddleId): Brick[] => {
  const riddle = RIDDLE_BY_ID[id], corner = cornerOf(id);
  return answerTo(riddle)!.map(({ x, z, across }, i) => {
    const piece = riddle.pieces[i], [w, d] = sizeLaid(piece, across), kind = BRICKS.find((one) => (one.w === piece.w && one.d === piece.d) || (one.w === piece.d && one.d === piece.w))!;
    return { what: kind.what, at: [corner.x + x + w / 2, TABLES[id].up + TABLE_HIGH, corner.z + z + d / 2], turn: kind.w === w && kind.d === d ? 0 : 1, colour: HUES[i % HUES.length] };
  });
});

export default function SolvedTables() {
  const solved = useGameStore((s) => s.places.riddles), bricks = useMemo(() => solved.flatMap(answerOn), [solved]);
  return bricks.length > 0 && <Brickwork of={bricks} />;
}
