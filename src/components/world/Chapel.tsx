'use client';
// The chapel, and the bell in its tower, which swings and rings when the day's work is done (game/chapel.ts).
import { useRef } from 'react';
import type * as THREE from 'three';
import { bellRings } from '@/game/chapel';
import { just } from '@/game/data/builds';
import { CHAPEL_BELL } from '@/game/data/landmarkBuilds';
import { worldEnv } from '@/game/env';
import type { PlacedBuilding } from '@/game/types';
import { audio } from '@/lib/audio';
import { BELL_LASTS } from '@/lib/bell';
import { UNIT } from '@/lib/scale';
import Piece, { Laid } from './Piece';
import { useWorldFrame } from './useWorldFrame';

/** The original has no bell: this is its goblet upside down, more than twice as large as one that somebody drinks from. */
const BELL = just('castle_accessories/02_l626900', 2.4 * UNIT, '#d9a92e');
/** how far it swings to either side, and how long to and fro takes it (radians, seconds) */
const SWINGS = 0.55, TO_AND_FRO = 1.9;

export default function Chapel({ x, z }: PlacedBuilding) {
  const bell = useRef<THREE.Group>(null), at = useRef({ time: worldEnv.time, left: 0 });
  useWorldFrame((_, dt) => {
    const now = at.current;
    if (bellRings(now.time, worldEnv.time)) {
      now.left = BELL_LASTS;
      audio.ringBell(x, z);
    }
    now.time = worldEnv.time;
    if (!now.left || !bell.current) return;
    now.left = Math.max(0, now.left - dt);
    bell.current.rotation.z = SWINGS * Math.min(1, now.left / 3) * Math.sin((2 * Math.PI * (BELL_LASTS - now.left)) / TO_AND_FRO);
  });
  return (
    <>
      <Piece type="chapel" />
      <group ref={bell} name="bell" position={[CHAPEL_BELL.x, CHAPEL_BELL.y, CHAPEL_BELL.z]}>
        <group rotation-x={Math.PI}><Laid build={BELL} /></group>
      </group>
    </>
  );
}
