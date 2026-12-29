'use client';
// Bats: some asleep under the roof of a cave, and some that fly round in it.
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useProp } from '../world/PropModel';
import { useWorldFrame } from '../world/useWorldFrame';

const BAT = '/assets/props/creatures/l3010300.glb';

/** one that flies round a spot, `r` metres from it and up and down a little: how fast, and the other way round if that is less than 0 */
export interface Flight { x: number; y: number; z: number; r: number; speed: number }

function Flying({ x, y, z, r, speed }: Flight) {
  const bat = useProp(BAT), own = useMemo(() => bat.clone(true), [bat]), group = useRef<THREE.Group>(null), at = useRef((x * 7.3 + z * 3.1) % 6.28);
  useWorldFrame((_, dt) => {
    const t = (at.current += dt * speed);
    group.current?.position.set(x + Math.cos(t) * r * (1 + 0.25 * Math.sin(t * 2.3)), y + Math.sin(t * 3.1) * 0.8 + Math.sin(t * 9) * 0.12, z + Math.sin(t) * r);
    group.current?.rotation.set(0, -t + (speed < 0 ? Math.PI : 0), Math.sin(t * 5) * 0.25);
  });
  return <group ref={group}><primitive object={own} /></group>;
}

function Asleep({ at, yaw }: { at: [x: number, y: number, z: number]; yaw: number }) {
  const bat = useProp(BAT), own = useMemo(() => bat.clone(true), [bat]);
  return <group position={at} rotation={[Math.PI, yaw, 0]}><primitive object={own} /></group>;
}

/** `asleep`: where they hold on to the roof */
export default function Bats({ flying, asleep }: { flying: readonly Flight[]; asleep: readonly [x: number, y: number, z: number][] }) {
  return (
    <Suspense fallback={null}>
      {flying.map((one, i) => <Flying key={i} {...one} />)}
      {asleep.map((at, i) => <Asleep key={i} at={at} yaw={i * 2.4} />)}
    </Suspense>
  );
}
