'use client';
import type { ReactNode } from 'react';
import { groundYIn } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { useGroundVersion } from './useGround';

/** What stands at (x, z) of the world where the player is, turned by `yaw`: at the height `y`, or on the ground there. */
export default function Grounded({ x, y, z, yaw = 0, children }: { x: number; y?: number; z: number; yaw?: number; children: ReactNode }) {
  useGroundVersion();
  const world = useGameStore((s) => s.destination);
  return <group position={[x, y ?? groundYIn(world, x, z), z]} rotation-y={yaw}>{children}</group>;
}
