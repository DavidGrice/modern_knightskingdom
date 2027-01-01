'use client';
// A lantern: its post, and a small flame under the roof of it.
import { Suspense } from 'react';
import { LANTERN_FLAME } from '@/game/data/townBuilds';
import { LIGHTS } from '@/game/data/lights';
import LabFlame from './LabFlame';
import Piece from './Piece';

export default function Lantern() {
  return (
    <>
      <Piece type="lantern" />
      <Suspense fallback={null}><LabFlame height={0.32} position={[0, LANTERN_FLAME, 0]} light={LIGHTS.torch} /></Suspense>
    </>
  );
}
