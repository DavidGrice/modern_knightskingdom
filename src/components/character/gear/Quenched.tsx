'use client';
// The element in a blade (lib/rig/quenched.ts), over the weapon that it is part of, and its light on all that is near.
import { useEffect, useState } from 'react';
import { BLADE_LIGHTS } from '@/game/data/lights';
import { loadBlade, middleOf, type Drawn } from '@/lib/rig/blades';
import type { Mould } from '@/lib/rig/moulds';
import { surgeAt, temperNow, temperOf } from '@/lib/rig/quenched';
import type { Element } from '@/lib/rig/tempers';
import Shine from '@/components/world/Shine';
import type { MeshProps } from './Moulded';

/** the light of lightning goes as lightning does, and that of all others is steady */
const SHARES: Partial<Record<Element, () => number>> = { lightning: () => surgeAt(temperNow()) };

export default function Quenched({ mould, element, mesh }: { mould: Mould; element: Element; mesh?: MeshProps }) {
  const [blade, setBlade] = useState<Drawn | null>(null), { face, air, motes } = temperOf(element);
  useEffect(() => {
    let wanted = true;
    loadBlade(mould).then((drawn) => { if (wanted) setBlade(drawn); }).catch((e) => console.error(`no blade of a ${mould}:`, e));
    return () => { wanted = false; };
  }, [mould]);
  return blade && (
    <>
      <mesh geometry={blade.face} material={face} {...mesh} castShadow={false} />
      <mesh geometry={blade.air} material={air} renderOrder={1} {...mesh} castShadow={false} />
      <mesh geometry={blade.motes} material={motes} renderOrder={1} {...mesh} castShadow={false} />
      <Shine light={BLADE_LIGHTS[element]} position={middleOf(mould)} share={SHARES[element]} />
    </>
  );
}
