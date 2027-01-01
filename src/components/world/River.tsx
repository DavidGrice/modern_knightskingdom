'use client';
// A length of a river, or the end of one, with its water.
import { DITCH_WATER, FLOWS } from '@/game/data/harborBuilds';
import { sizeFor } from '@/game/data/buildables';
import Water from '../places/Water';
import Piece from './Piece';

export default function River({ end = false }: { end?: boolean }) {
  const { y, wide, long } = FLOWS, [, deep] = sizeFor('river_end', 0);
  return (
    <>
      <Piece type={end ? 'river_end' : 'river'} />
      {end
        // (the half of a round that lies within its bank; what would lie before its front is under that of the next length)
        ? <group position={[0, 0, deep / 2]}><Water at={[0, y, 0]} w={wide} d={0.02} /><HalfRound y={y} wide={wide} long={FLOWS.end} /></group>
        : <Water at={[0, y, 0]} w={wide} d={long} />}
    </>
  );
}

/** a length of a moat */
export function Moat() {
  return <><Piece type="moat" /><Water at={[0, FLOWS.y, 0]} w={DITCH_WATER.wide} d={DITCH_WATER.long} /></>;
}

/** the round end, as steps of a plank's width: each as wide as the round is there */
function HalfRound({ y, wide, long }: { y: number; wide: number; long: number }) {
  const steps = 8;
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 0.5) / steps, w = wide * Math.sqrt(1 - t * t);
    return <Water key={i} at={[0, y, -t * long]} w={w} d={long / steps} />;
  });
}
