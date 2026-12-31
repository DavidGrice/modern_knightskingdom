'use client';
// Tools the original has none of, put together of what it has: the shaft of its spear, sawn to a length, Cedric's horns, and
// its loose bricks. They go through the ring of a hand's fingers like everything else it holds, upright, and what they
// strike with to the front. Heights are in the original's units (a stud is 8), from where the hand is.
import { Suspense, useEffect, useState } from 'react';
import type * as THREE from 'three';
import { layOut } from '@/game/data/builds';
import { MALLET, REEL } from '@/game/data/gearBuilds';
import { loadShaft, type Sawn } from '@/lib/rig/moulds';
import { UNIT } from '@/lib/scale';
import { Laid } from '@/components/world/Piece';
import Moulded, { type MeshProps } from './Moulded';

type Tool = { mesh?: MeshProps };

export function Shaft({ from, to, tip, mesh }: Tool & Sawn) {
  const [shaft, setShaft] = useState<THREE.Mesh | null>(null);
  useEffect(() => {
    let wanted = true;
    loadShaft({ from, to, tip }).then((first) => { if (wanted) setShaft(first.clone()); }).catch((e) => console.error('no shaft:', e));
    return () => { wanted = false; };
  }, [from, to, tip]);
  return shaft && <primitive object={shaft} {...mesh} />;
}

/** the middle of the horns on their helmet, and how far their points lean forward from there */
const HORNS = { x: 0.3, y: 15.9, z: 4.4, lean: Math.atan2(4, 6.5) };

export function Pickaxe({ mesh }: Tool) {
  return (
    <group>
      <Shaft from={-10} to={25} mesh={mesh} />
      {/* one point to the front and one to the back, and both down */}
      <group position-y={22.6 * UNIT} rotation={[Math.PI - HORNS.lean, Math.PI / 2, 0, 'YXZ']}>
        <group position={[-HORNS.x * UNIT, -HORNS.y * UNIT, -HORNS.z * UNIT]}><Moulded mould="horns" metal="steel" mesh={mesh} /></group>
      </group>
    </group>
  );
}

/** the head of the hammer: how long it is and how thick, and how high its middle and its top are over the hand (metres) */
const [THICK, LONG] = layOut(MALLET).size, HEAD = 16 * UNIT;
export const HAMMER_TOP = HEAD + THICK / 2;

export function Hammer({ mesh }: Tool) {
  return (
    <group>
      <Shaft from={-8} to={18} mesh={mesh} />
      <group position={[0, HEAD, -LONG / 2]} rotation-x={Math.PI / 2}><Suspense fallback={null}><Laid build={MALLET} mesh={mesh} /></Suspense></group>
    </group>
  );
}

export function Rod({ mesh }: Tool) {
  return (
    <group>
      <Shaft from={-7} to={52} tip={0.25} mesh={mesh} />
      <group position={[1.6 * UNIT, 7 * UNIT, 5 * UNIT]} rotation-z={Math.PI / 2}><Suspense fallback={null}><Laid build={REEL} mesh={mesh} /></Suspense></group>
    </group>
  );
}
