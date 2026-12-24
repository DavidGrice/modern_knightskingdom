'use client';
// CLN-25 · the pieces the destinations' set dressing is built from: a group that stands on the ground there at its own
// spot (Grounded: the court's dressing, the guild halls, Cedric's camp, the Battle Dome, the bakes' own people and
// props), and a pennant on its pole (Pennant).
import * as THREE from 'three';
import { sampleTemplateGroundY } from '@/game/ground';
import { useGroundVersion } from './useGround';

// origin-offset for a piece rendered inside DestinationScope.tsx's own
// group (already translated by dest.origin) — a call site that is not in
// one (GuildHalls.tsx's) passes nothing and keeps its absolute position.
export const ZERO_OFFSET = { x: 0, z: 0 };

/** A child group standing on the visited place's ground at its own spot, `lift` above it and turned by `yaw`. `x` and `z`
 *  are the world's own whatever scope the group hangs in: only the position it is given is less `originOffset`. */
export function Grounded({ x, z, lift = 0, yaw = 0, originOffset = ZERO_OFFSET, children }: {
  x: number; z: number; lift?: number; yaw?: number; originOffset?: { x: number; z: number }; children: React.ReactNode;
}) {
  useGroundVersion();
  return <group position={[x - originOffset.x, sampleTemplateGroundY(x, z) + lift, z - originOffset.z]} rotation-y={yaw}>{children}</group>;
}

/** pennant pole — the same simple procedural flag treatment as ClaimFlag,
 *  in tourney colors */
export function Pennant({ color }: { color: string }) {
  return (
    <group>
      <mesh position-y={1.5} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 3, 6]} />
        <meshStandardMaterial color="#6b4a2a" roughness={1} />
      </mesh>
      <mesh position={[0.4, 2.6, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.8, 0.5]} />
        <meshStandardMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
