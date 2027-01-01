'use client';
// The water mill, and its wheel, which the river turns: always the same way, and faster after rain.
import { useRef } from 'react';
import type * as THREE from 'three';
import { WHEEL } from '@/game/data/harborBuilds';
import { WHEEL_AT } from '@/game/data/townBuilds';
import { worldEnv } from '@/game/env';
import Piece, { Laid } from './Piece';
import { useWorldFrame } from './useWorldFrame';

/** radians a second: on a fine day, and how many times that while it rains hard */
const PACE = 0.55, FLOOD = 2;

export default function Watermill() {
  const wheel = useRef<THREE.Group>(null), pace = useRef(PACE);
  useWorldFrame((_, dt) => {
    pace.current += (PACE * (1 + (FLOOD - 1) * worldEnv.rain) - pace.current) * Math.min(1, 0.2 * dt);
    if (wheel.current) wheel.current.rotation.z = (wheel.current.rotation.z + pace.current * dt) % (2 * Math.PI);
  });
  return (
    <>
      <Piece type="watermill" />
      <group ref={wheel} name="wheel" position={[WHEEL_AT.x, WHEEL_AT.y, WHEEL_AT.z]}>
        <group rotation-x={-Math.PI / 2}><Laid build={WHEEL} /></group>
      </group>
    </>
  );
}
