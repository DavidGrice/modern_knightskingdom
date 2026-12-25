'use client';
// What a camp of besiegers has ready for its engines: what the Stone Thrower throws, a round stone, piled up. Two rows of
// them lie end to end, three stones wide, two and one.
import { useMemo } from 'react';
import { loadOf } from './engineInView';
import { usePiece } from './Piece';

/** whose stones they are, and how thick and how long one is (metres) */
const THROWER = 'oc6096-3', THICK = 0.4, LONG = 0.56;
const PILE = [-0.5, 0.5].flatMap((row) => [3, 2, 1].flatMap((many, layer) => (
  Array.from({ length: many }, (_, i): [number, number, number] => (
    [(i - (many - 1) / 2) * THICK, THICK / 2 + layer * THICK * Math.sin(Math.PI / 3), row * LONG]
  ))
)));

export default function ShotPile() {
  const thrower = usePiece(THROWER);
  const stones = useMemo(() => PILE.map(() => loadOf({ type: THROWER, nth: 0, scale: 1 }, thrower)), [thrower]);
  return stones.map((stone, i) => <primitive key={i} object={stone} position={PILE[i]} />);
}
