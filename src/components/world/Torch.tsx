'use client';
// A torch: the original's standard pole with the game's own fire on it. A piece of the catalogue, and in most rooms.
import { Suspense } from 'react';
import { heightOf } from '@/game/data/buildables';
import LabFlame from './LabFlame';
import PropModel from './PropModel';

export default function Torch() {
  return (
    <group>
      <Suspense
        fallback={
          <mesh position-y={heightOf('torch') / 2} castShadow>
            <cylinderGeometry args={[0.045, 0.06, heightOf('torch'), 7]} />
            <meshStandardMaterial color="#5d3d20" roughness={1} />
          </mesh>
        }
      >
        <PropModel url="/assets/props/castle_accessories/04_l395700.glb" height={heightOf('torch')} />
      </Suspense>
      <Suspense fallback={null}>
        <LabFlame height={0.42} position={[0, heightOf('torch'), 0]} intensity={7} distance={11} />
      </Suspense>
    </group>
  );
}
