'use client';
// The longbow, held upright in the left hand with an arrow on its string. The original's is always a little drawn; the
// player's goes back as far as they draw it, and the arrow with it.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Made } from '@/lib/rig/moulds';
import type { Element } from '@/lib/rig/tempers';
import { UNIT } from '@/lib/scale';
import { NOCK, nockAt } from './bowString';
import Moulded, { useMould, type MeshProps } from './Moulded';
import Quenched from './Quenched';

/** a bow's string for itself, to be drawn: gives back what draws it so far from where it is in the original */
function ownString(bow: THREE.Mesh): (back: number) => void {
  bow.geometry = bow.geometry.clone();
  const corners = bow.geometry.getAttribute('position');
  const nock = Array.from({ length: corners.count }, (_, i) => i).filter((i) => corners.getX(i) < NOCK + 0.5 * UNIT);
  const was = nock.map((i) => corners.getX(i));
  return (back) => {
    nock.forEach((i, n) => corners.setX(i, was[n] + back));
    corners.needsUpdate = true;
  };
}

export default function Bow({ loaded = true, drawn, mesh, metal, grip, element }: Omit<Made, 'mould'> & {
  /** what the heads of its arrows were quenched in */
  element?: Element;
  loaded?: boolean;
  /** how far it is drawn now, 0 to 1; asked every frame */
  drawn?: () => number;
  mesh?: MeshProps;
}) {
  const bow = useMould({ mould: 'bow', metal, grip });
  const arrow = useRef<THREE.Group>(null);
  const draws = !!drawn;
  const pull = useMemo(() => bow && draws ? ownString(bow) : null, [bow, draws]);
  useEffect(() => bow && pull ? () => bow.geometry.dispose() : undefined, [bow, pull]);
  useFrame(() => {
    if (!drawn || !pull) return;
    const back = nockAt(drawn()) - NOCK;
    pull(back);
    if (arrow.current) arrow.current.position.x = back;
  });
  return (
    <>
      {bow && <primitive object={bow} {...mesh} />}
      <group ref={arrow}>
        {loaded && <Moulded mould="arrow" metal={metal} grip={grip} mesh={mesh} />}
        {loaded && element && <Quenched mould="arrow" element={element} mesh={mesh} />}
      </group>
    </>
  );
}
