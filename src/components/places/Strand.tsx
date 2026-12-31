'use client';
// What there is to be seen on the Amber Coast that no other place has: the amber at the edge of the water, which glints, and the poles of the
// race.
import { Suspense, useMemo } from 'react';
import { urlOf } from '@/game/data/modelSizes';
import { useGameStore } from '@/game/store/gameStore';
import { TIDE } from '@/game/wilds/coast/plan';
import { amberLeft, PIECES } from '@/game/wilds/coast/tide';
import { wildY } from '@/game/wilds/land';
import { InstancedProp } from '../world/InstancedProps';
import ContestMarks from './ContestMarks';
import { CRYSTAL } from './Crystals';
import Glows, { type Glow } from './Glows';

const AMBER = '#f08a1c', FROM = { x: 0, y: 0, z: 0 };
const GLINTS: readonly Glow[] = Array.from({ length: PIECES }, () => ({ x: 0, y: 0, z: 0, r: 0.9, colour: '#ffb347' }));

function Amber() {
  const places = useGameStore((s) => s.places), day = useGameStore((s) => s.dayCount);
  const nodes = useMemo(() => amberLeft(places, day).map((nth) => {
    const [x, z] = TIDE[nth];
    return { x, y: wildY('amber-coast', x, z) + 0.02, z, yaw: nth * 1.7, scale: 1.5, color: AMBER };
  }), [places, day]);
  return (
    <>
      <Suspense fallback={null}><InstancedProp url={urlOf('castle_accessories/00_l3015300')} look={CRYSTAL} nodes={nodes} /></Suspense>
      <Glows of={GLINTS} now={(nth, out, seconds) => {
        const at = nodes[nth];
        // (each glints for a moment, now and then)
        if (at) out.set(at.x, at.y + 0.25, at.z, Math.max(0, Math.sin(seconds * 1.4 + nth * 1.9)) ** 6 * 0.8); else out.w = 0;
      }} />
    </>
  );
}

export default function Strand() { return <><Amber /><ContestMarks place="amber-coast" how="ride" from={FROM} /></>; }
