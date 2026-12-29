'use client';
// Still water: a rectangle of it, or a round one, whose ripples drift.
import { useRippleTexture } from '../world/useRippleTexture';
import { useWorldFrame } from '../world/useWorldFrame';

/** `at`: its middle, as high as it stands; `w` metres across, or `w` by `d` (metres) */
export default function Water({ at, w, d = 0, colour = '#7fd0dd', opacity = 0.8 }: {
  at: [x: number, y: number, z: number]; w: number; d?: number; colour?: string; opacity?: number;
}) {
  const ripple = useRippleTexture();
  ripple.repeat.set(w / 4, (d || w) / 4);
  useWorldFrame((_, dt) => {
    ripple.offset.x += dt * 0.012;
    ripple.offset.y += dt * 0.005;
  });
  return (
    <mesh position={at} rotation-x={-Math.PI / 2} receiveShadow>
      {d ? <planeGeometry args={[w, d]} /> : <circleGeometry args={[w / 2, 40]} />}
      <meshStandardMaterial map={ripple} color={colour} roughness={0.3} metalness={0.1} transparent opacity={opacity} />
    </mesh>
  );
}
