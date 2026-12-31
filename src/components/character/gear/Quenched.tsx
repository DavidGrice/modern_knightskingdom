'use client';
// The element in a blade, or in the head of a bolt or an arrow (lib/rig/quenched.ts), over the thing that it is part of, and its light
// on all that is near.
import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Light } from '@/lib/shining';
import { BLADE_LIGHTS } from '@/game/data/lights';
import { frameOf, loadBlade, middleOf, type Drawn } from '@/lib/rig/blades';
import type { Mould } from '@/lib/rig/moulds';
import { surgeAt, temperNow, temperOf } from '@/lib/rig/quenched';
import type { Element } from '@/lib/rig/tempers';
import Shine from '@/components/world/Shine';
import type { MeshProps } from './Moulded';

/** the light of lightning goes as lightning does, and that of all others is steady */
const SHARES: Partial<Record<Element, () => number>> = { lightning: () => surgeAt(temperNow()) };

export default function Quenched({ mould, element, lights = BLADE_LIGHTS, left, mesh }: {
  mould: Mould;
  element: Element;
  /** how each of them lights what is near */
  lights?: Readonly<Record<Element, Light>>;
  /** how much of it is left, where it goes out: 1 to 0; asked every frame */
  left?: () => number;
  mesh?: MeshProps;
}) {
  const [blade, setBlade] = useState<Drawn | null>(null), { face, air, motes } = temperOf(element), round = useRef<THREE.Group>(null);
  useEffect(() => {
    let wanted = true;
    loadBlade(mould).then((drawn) => { if (wanted) setBlade(drawn); }).catch((e) => console.error(`no blade of a ${mould}:`, e));
    return () => { wanted = false; };
  }, [mould]);
  useFrame(() => { if (left) round.current?.scale.setScalar(Math.max(0.01, left())); });
  const own = SHARES[element], share = left ? () => left() * (own?.() ?? 1) : own;
  return blade && (
    <>
      <mesh geometry={blade.face} material={face} {...mesh} castShadow={false} />
      <group ref={round} {...frameOf(mould)}>
        <mesh geometry={blade.air} material={air} renderOrder={1} {...mesh} castShadow={false} />
        <mesh geometry={blade.motes} material={motes} renderOrder={1} {...mesh} castShadow={false} />
        <Shine light={lights[element]} position={middleOf(mould)} share={share} />
      </group>
    </>
  );
}
