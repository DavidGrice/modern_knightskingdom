'use client';
// The ladders by which the guards get up to their posts on a tower or a castle's wall, and the player after them
// (game/guardPost.ts): two rails of wood and as many rungs as it takes.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGameStore } from '@/game/store/gameStore';
import { postLadders } from '@/game/guardPost';
import { figureTurn } from '@/game/facing';
import { useGroundVersion } from './useGround';

const WOOD = new THREE.MeshStandardMaterial({ color: '#5d3d20', roughness: 0.9 });
/** how far apart the rails are, and how thick; how far apart the rungs are, and how thick (metres) */
const WIDE = 0.62, RAIL = 0.09, RISE = 0.34, RUNG = 0.06;

/** a ladder so high, its foot at the origin */
function ladderGeometry(height: number): THREE.BufferGeometry {
  const rail = (side: number) => new THREE.BoxGeometry(RAIL, height, RAIL).translate((side * WIDE) / 2, height / 2, 0);
  const rungs = Array.from({ length: Math.floor((height - RUNG) / RISE) }, (_, i) => (
    new THREE.BoxGeometry(WIDE, RUNG, RUNG).translate(0, (i + 1) * RISE, 0)
  ));
  return mergeGeometries([rail(-1), rail(1), ...rungs]);
}

function Ladder({ height }: { height: number }) {
  const geometry = useMemo(() => ladderGeometry(height), [height]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={WOOD} castShadow receiveShadow />;
}

export default function PostLadders() {
  const villagers = useGameStore((s) => s.villagers), buildings = useGameStore((s) => s.buildings), keep = useGameStore((s) => s.keep);
  // whatever else can move the foot of a way up: the land, water dug there, a gate beside it that opens (wayUp.ts)
  const land = useGroundVersion(), water = useGameStore((s) => s.waterworks), gates = useGameStore((s) => s.gateOpen);
  const ladders = useMemo(() => postLadders({ villagers, buildings, keep }), [villagers, buildings, keep, land, water, gates]);
  return (
    <>
      {ladders.map(({ id, x, y, z, yaw, height }) => (
        <group key={id} position={[x, y, z]} rotation-y={figureTurn(yaw)}><Ladder height={height} /></group>
      ))}
    </>
  );
}
