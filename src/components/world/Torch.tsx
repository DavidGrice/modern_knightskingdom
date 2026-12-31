'use client';
// A torch: the original's standard pole with the game's own fire on it. A piece of the catalogue, and in most rooms.
import { Suspense } from 'react';
import { heightOf } from '@/game/data/buildables';
import { LIGHTS } from '@/game/data/lights';
import type { Light } from '@/lib/shining';
import LabFlame from './LabFlame';
import Piece from './Piece';

export default function Torch({ light = LIGHTS.torch }: { light?: Light }) {
  return (
    <group>
      <Suspense fallback={null}>
        <Piece type="torch" />
      </Suspense>
      <Suspense fallback={null}>
        <LabFlame height={0.42} position={[0, heightOf('torch'), 0]} light={light} />
      </Suspense>
    </group>
  );
}
