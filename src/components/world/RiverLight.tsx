'use client';
// The lighthouse of a river, and the fire at its top.
import { Suspense } from 'react';
import { BEACON } from '@/game/data/harborBuilds';
import { LIGHTS } from '@/game/data/lights';
import LabFlame from './LabFlame';
import Piece from './Piece';

export default function RiverLight() {
  return (
    <>
      <Piece type="lighthouse" />
      <Suspense fallback={null}><LabFlame height={1.1} position={[0, BEACON, 0]} light={LIGHTS.campfire} /></Suspense>
    </>
  );
}
