'use client';
// A town's fountain, with the water in its basin and in the bowl over that.
import { FALLS } from '@/game/data/townBuilds';
import Water from '../places/Water';
import Piece from './Piece';

export default function TownFountain() {
  return (
    <>
      <Piece type="town_fountain" />
      <Water at={[0, FALLS.low, 0]} w={2 * FALLS.basin} />
      <Water at={[0, FALLS.high, 0]} w={2 * FALLS.bowl} />
    </>
  );
}
