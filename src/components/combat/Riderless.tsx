'use client';
// Horses whose riders have been thrown (game/combat/riderless.ts), on their way out of a raid.
import { Suspense, useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import { isGone, useRiderless, type Riderless as Horse } from '@/game/combat/riderless';
import { roadExit } from '@/game/enemyAi/movement';
import { figureTurn } from '@/game/facing';
import { homeGroundY } from '@/game/ground';
import { navSteer } from '@/game/navgrid';
import { wrapAngle } from '@/lib/math';
import RiggedProp from '../world/RiggedProp';
import { useWorldFrame } from '../world/useWorldFrame';

/** how fast they run (metres a second), and for how long: by then they are 80 m off */
const PACE = 8, FOR = 10, TURN_RATE = 6;

function Bolting({ of: h }: { of: Horse }) {
  const group = useRef<Group>(null);
  const place = () => {
    group.current!.position.set(h.x, homeGroundY(h.x, h.z), h.z);
    group.current!.rotation.y = figureTurn(h.yaw);
  };
  useLayoutEffect(place);
  useWorldFrame((_, dt) => {
    const to = roadExit(), { nx, nz, dist } = navSteer(h, to.x, to.z, dt);
    if ((h.ran += dt) > FOR || dist < 2) { isGone(h); return; }
    h.x += nx * PACE * dt;
    h.z += nz * PACE * dt;
    h.yaw += wrapAngle(Math.atan2(-nx, -nz) - h.yaw) * Math.min(1, dt * TURN_RATE);
    place();
  });
  return <group ref={group}><Suspense fallback={null}><RiggedProp assetId={h.asset} gaitSpeed={PACE} /></Suspense></group>;
}

export default function Riderless() {
  return useRiderless((s) => s.horses).map((h) => <Bolting key={h.id} of={h} />);
}
