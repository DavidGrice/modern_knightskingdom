'use client';
import type { ReactNode } from 'react';
import { groundYIn } from '@/game/ground';
import { useGameStore } from '@/game/store/gameStore';
import { useGroundVersion } from './useGround';

/** What stands at (x, z) of a `world`, or of the one where the player is, turned by `yaw`: at the height `y`, or on the ground there. */
export default function Grounded({ x, y, z, yaw = 0, world, children }: { x: number; y?: number; z: number; yaw?: number; world?: string | null; children: ReactNode }) {
  useGroundVersion();
  const here = useGameStore((s) => s.destination);
  return <group position={[x, y ?? groundYIn(world === undefined ? here : world, x, z), z]} rotation-y={yaw}>{children}</group>;
}
