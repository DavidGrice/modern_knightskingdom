'use client';
// A ladder against a wall: the original's own, as many on top of each other as it takes. What is too much stands in the ground.
import { laddersTo } from '@/game/data/landBuilds';
import { Laid } from './Piece';

export default function Ladder({ height }: { height: number }) {
  const { build, high } = laddersTo(height);
  return <group position-y={height - high}><Laid build={build} /></group>;
}
