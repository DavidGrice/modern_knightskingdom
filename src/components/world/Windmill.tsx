'use client';
// The windmill, and its sails, which go round with the wind: at their ease on a fine day, and faster the harder it rains.
import { useRef } from 'react';
import type * as THREE from 'three';
import { MILL_AXLE, SAILS } from '@/game/data/landmarkBuilds';
import { worldEnv } from '@/game/env';
import { sailsPace } from '@/game/mill';
import { hashId } from '@/lib/rng';
import Piece, { Laid } from './Piece';
import { useWorldFrame } from './useWorldFrame';

/** how soon they are at the pace that the wind has them go at (a part of it in a second) */
const HEEDS = 0.6;

export default function Windmill({ id }: { id: string }) {
  const sails = useRef<THREE.Group>(null), pace = useRef(sailsPace(worldEnv.rain));
  useWorldFrame((_, dt) => {
    pace.current += (sailsPace(worldEnv.rain) - pace.current) * Math.min(1, HEEDS * dt);
    // (as one stands before it they go round to the left)
    if (sails.current) sails.current.rotation.z = (sails.current.rotation.z + pace.current * dt) % (2 * Math.PI);
  });
  const { x, y, z } = MILL_AXLE;
  return (
    <>
      <Piece type="windmill" />
      {/* (two mills beside each other do not turn as one) */}
      <group ref={sails} name="sails" position={[x, y, z]} rotation-z={hashId(id) % 7}>
        <group rotation-x={Math.PI / 2}><Laid build={SAILS} /></group>
      </group>
    </>
  );
}
