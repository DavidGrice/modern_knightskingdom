'use client';
// A paddock, and the two horses in it. They belong to the place and are nobody's to ride: a horse of the player's own stands in a
// stable (game/stalls.ts).
import { Suspense } from 'react';
import Piece from './Piece';
import RiggedProp from './RiggedProp';

/** which they are, where each stands and which way it looks */
const HORSES = [{ id: 'l7339200', x: -0.9, z: 0.9, yaw: 0.7 }, { id: 'l7339211', x: 1.1, z: 1.3, yaw: -1.9 }] as const;

export default function Paddock() {
  return (
    <>
      <Piece type="paddock" />
      <Suspense fallback={null}>
        {HORSES.map(({ id, x, z, yaw }) => <group key={id} name="horse" position={[x, 0, z]} rotation-y={yaw}><RiggedProp assetId={id} gaitSpeed={0} /></group>)}
      </Suspense>
    </>
  );
}
