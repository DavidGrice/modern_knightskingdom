'use client';
import type { ReactNode } from 'react';
import { destinationGroundY } from '@/game/ground';
import { useGroundVersion } from './useGround';

/** What stands at (x, z) of the world that is visited, turned by `yaw`: at the height `y`, or on the ground there. */
export default function Grounded({ x, y, z, yaw = 0, children }: { x: number; y?: number; z: number; yaw?: number; children: ReactNode }) {
  useGroundVersion();
  return <group position={[x, y ?? destinationGroundY(x, z), z]} rotation-y={yaw}>{children}</group>;
}
