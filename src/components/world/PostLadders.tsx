'use client';
// The ladders by which the guards get up to their posts on a tower or a castle's wall, and the player after them
// (game/guardPost.ts).
import { Suspense, useMemo } from 'react';
import { useGameStore } from '@/game/store/gameStore';
import { postLadders } from '@/game/guardPost';
import { figureTurn } from '@/game/facing';
import Ladder from './Ladder';
import { useGroundVersion } from './useGround';

export default function PostLadders() {
  const villagers = useGameStore((s) => s.villagers), buildings = useGameStore((s) => s.buildings), keep = useGameStore((s) => s.keep);
  // whatever else can move the foot of a way up: the land, water dug there, a gate beside it that opens (wayUp.ts)
  const land = useGroundVersion(), water = useGameStore((s) => s.waterworks), gates = useGameStore((s) => s.gateOpen);
  const ladders = useMemo(() => postLadders({ villagers, buildings, keep }), [villagers, buildings, keep, land, water, gates]);
  return (
    <Suspense fallback={null}>
      {ladders.map(({ id, x, y, z, yaw, height }) => (
        <group key={id} position={[x, y, z]} rotation-y={figureTurn(yaw)}><Ladder height={height} /></group>
      ))}
    </Suspense>
  );
}
