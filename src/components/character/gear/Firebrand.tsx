'use client';
// A torch in somebody's hand: a length of the shaft of the original's spear, and on it the original's flame, which stands upright
// however the arm swings and lights whatever they come by.
import { Suspense, useEffect, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LIGHTS } from '@/game/data/lights';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { BURDENS } from '@/lib/rig/stances';
import { UNIT } from '@/lib/scale';
import { fireOf, useFire } from '@/components/world/LabFlame';
import Shine from '@/components/world/Shine';
import { useDark } from '@/components/world/useDark';
import { Shaft } from './tools';

/** (one for all of them, made when somebody first has one) */
let flame: THREE.BufferGeometry | undefined;
const flameOf = () => (flame ??= fireOf([{ at: [0, -0.03, 0], tall: 0.36 }]));
/** where it ends under the hand and over it (the original's units) */
const FROM = -7, TO = 15;
const turned = new THREE.Quaternion();

function Flame() {
  const top = useRef<THREE.Group>(null), fire = useFire('carried');
  useFrame(() => {
    const { current } = top;
    if (current?.parent) current.quaternion.copy(current.parent.getWorldQuaternion(turned).invert());
  });
  return (
    <group ref={top} position-y={TO * UNIT}>
      <mesh geometry={flameOf()} material={fire} raycast={() => null} />
      <Shine light={LIGHTS.firebrand} position={[0, 0.25, 0]} />
    </group>
  );
}

/** Puts one into the left hand of `rig` whenever it is dark, and has that arm hold it out. */
export function ByTorchlight({ rig }: { rig: RiggedMinifig }) {
  const isDark = useDark();
  useEffect(() => {
    if (!isDark) return;
    rig.animator.carry(BURDENS.torch);
    return () => rig.animator.carry(null);
  }, [rig, isDark]);
  return isDark && createPortal(<Firebrand />, rig.grips.left);
}

function Firebrand() {
  return (
    <group name="a torch in the hand">
      <Shaft from={FROM} to={TO} />
      <Suspense fallback={null}><Flame /></Suspense>
    </group>
  );
}
