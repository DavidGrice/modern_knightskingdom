'use client';
// L62 · The horse you are actually sitting on.
//
// Riding used to be a speed buff with a raised camera: the horse was hidden
// the moment you mounted (Wildlife.tsx drops the meadow instance) and nothing
// drew it again, so you could not see the animal until you got off it.
//
// This draws the mount under the rider, its saddle where the player stands and
// facing as they do, so a first-person view looks out over its neck and mane the
// way a rider does. (There is no rider to be seen: whoever rides sees through their
// own eyes, components/fps/cameraRig.ts.) The legs run off the player's real
// ground speed, so a walk looks like a walk and a gallop looks like a gallop.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ridingState } from '@/game/riding';
import { figureTurn } from '@/game/facing';
import { modelName } from '@/lib/modelName';
import { playerState } from '../fps/PlayerController';
import RiggedProp from './RiggedProp';
import { useCover } from './silhouettes';
import { useWorldFrame } from './useWorldFrame';

export default function MountedHorse() {
  const [asset, setAsset] = useState<string | null>(null);
  const group = useRef<THREE.Group>(null);
  useCover(group);
  const last = useRef({ x: 0, z: 0, v: 0 });
  const [gait, setGait] = useState(0);

  // the mount is a mutable leaf module, so poll it rather than trying to make
  // the input path re-render React
  useEffect(() => {
    const t = setInterval(() => {
      const url = ridingState.active ? ridingState.horseUrl : null;
      const id = url ? modelName(url) : null;
      setAsset((prev) => (prev === id ? prev : id));
    }, 120);
    return () => clearInterval(t);
  }, []);

  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g || !ridingState.active) return;
    // on the ground the player is on: their eye alone is higher in the saddle (riding.ts's eyeHeight)
    g.position.set(playerState.x, playerState.y, playerState.z);
    g.rotation.y = figureTurn(ridingState.heading ?? playerState.yaw);

    // gait from real displacement, so it never disagrees with how fast the
    // ground is actually going by
    const l = last.current;
    const moved = Math.hypot(playerState.x - l.x, playerState.z - l.z) / Math.max(dt, 1 / 240);
    l.x = playerState.x; l.z = playerState.z;
    const want = moved > 0.5 ? Math.min(moved, 12) : 0;
    if (Math.abs(want - l.v) > 1) { l.v = want; setGait(want); }
  });

  if (!asset) return null;
  return (
    <group ref={group}>
      <RiggedProp assetId={asset} gaitSpeed={gait} />
    </group>
  );
}
