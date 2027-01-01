'use client';
// The end of an aqueduct: the water that falls from its spout, and the basin that it falls into.
import { DoubleSide } from 'three';
import { FALLING } from '@/game/data/cityBuilds';
import Water from '../places/Water';
import Piece from './Piece';
import { useRippleTexture } from './useRippleTexture';
import { useWorldFrame } from './useWorldFrame';

/** how fast it falls (heights of its picture in a second), and how far it bows out from the spout on its way down (metres) */
const FAST = 0.9, BOW = 0.35, STEPS = 6;

export default function Waterfall() {
  const { x, z, top, low, wide, pool } = FALLING, high = top - low, ripple = useRippleTexture();
  ripple.repeat.set(wide / 1.2, high / STEPS / 1.2);
  useWorldFrame((_, dt) => { ripple.offset.y += dt * FAST; });
  return (
    <>
      <Piece type="waterfall" />
      <Water at={[pool.x, low, pool.z]} w={pool.wide} />
      {Array.from({ length: STEPS }, (_, i) => {
        // (a piece of its fall: from where it is `i` steps down to where it is a step further, as a thing falls that was pushed)
        const at = (n: number) => ({ y: top - high * (n / STEPS), z: z + BOW * Math.sqrt(n / STEPS) }), a = at(i), b = at(i + 1);
        return (
          <mesh key={i} position={[x, (a.y + b.y) / 2, (a.z + b.z) / 2]} rotation-x={-Math.atan2(b.z - a.z, a.y - b.y)}>
            <planeGeometry args={[wide, Math.hypot(a.y - b.y, b.z - a.z)]} />
            <meshStandardMaterial map={ripple} color="#bfe6f2" roughness={0.3} transparent opacity={0.72} side={DoubleSide} />
          </mesh>
        );
      })}
    </>
  );
}
