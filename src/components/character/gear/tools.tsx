'use client';
// Tools the original has none of, built here for a brick figure's hand: through the ring of its fingers like everything else
// it holds (a ring takes a shaft as thick as this), upright, and what they strike with to the front.
import { UNIT } from '@/lib/rig/figures';
import type { MeshProps } from './Moulded';

type Tool = { mesh?: MeshProps };
const WOOD = '#6b4a2a';

/** a round bar from height `from` to height `to`, all in a model file's units: millimetres of a real brick */
function Shaft({ from, to, r = 1.55, tip = r, color = WOOD, mesh }: Tool & { from: number; to: number; r?: number; tip?: number; color?: string }) {
  return (
    <mesh position-y={(from + to) / 2} castShadow {...mesh}>
      <cylinderGeometry args={[tip, r, to - from, 10]} />
      <meshStandardMaterial color={color} roughness={0.85} />
    </mesh>
  );
}

export function Pickaxe({ mesh }: Tool) {
  return (
    <group scale={UNIT}>
      <Shaft from={-10} to={25} mesh={mesh} />
      {/* the two arms of its head, each bent down a little to its point */}
      {[1, -1].map((side) => (
        <mesh key={side} position={[0, 22.6, side * 6]} rotation-x={side * (Math.PI / 2 + 0.24)} castShadow {...mesh}>
          <cylinderGeometry args={[0.4, 2.1, 13, 8]} />
          <meshStandardMaterial color="#8a8a90" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export function Hammer({ mesh }: Tool) {
  return (
    <group scale={UNIT}>
      <Shaft from={-8} to={16} mesh={mesh} />
      <mesh position-y={16} rotation-x={Math.PI / 2} castShadow {...mesh}>
        <cylinderGeometry args={[3.6, 3.6, 12, 12]} />
        <meshStandardMaterial color="#8a6234" roughness={0.85} />
      </mesh>
    </group>
  );
}

export function Rod({ mesh }: Tool) {
  return (
    <group scale={UNIT}>
      <Shaft from={-7} to={7} color="#4a3520" mesh={mesh} />
      <Shaft from={7} to={52} r={1} tip={0.35} color="#8a6234" mesh={mesh} />
      {/* its reel */}
      <mesh position={[0, 7, 2.6]} rotation-z={Math.PI / 2} castShadow {...mesh}>
        <cylinderGeometry args={[2, 2, 2.4, 10]} />
        <meshStandardMaterial color="#8a8a90" metalness={0.5} roughness={0.45} />
      </mesh>
    </group>
  );
}
