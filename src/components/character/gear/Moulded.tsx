'use client';
// One of the original's own things (lib/rig/moulds.ts), hung in a hand or on a bone.
import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import { loadMould, type Mould, type Steel } from '@/lib/rig/moulds';

interface Made { mould: Mould; steel?: Steel }

/** how the meshes of a thing are drawn, where that is not as those of a figure are: with a shadow */
export type MeshProps = Partial<Pick<THREE.Mesh, 'castShadow' | 'onBeforeRender' | 'onAfterRender'>>;

/** one of them to have for oneself (its shape and materials are everybody's); null until it has loaded */
export function useMould({ mould, steel }: Made): THREE.Mesh | null {
  const [thing, setThing] = useState<THREE.Mesh | null>(null);
  useEffect(() => {
    let wanted = true;
    loadMould({ mould, steel })
      .then((first) => { if (wanted) setThing(first.clone()); })
      .catch((e) => console.error(`no ${mould}:`, e));
    return () => { wanted = false; };
  }, [mould, steel]);
  return thing;
}

export default function Moulded({ mesh, ...made }: Made & { mesh?: MeshProps }) {
  const thing = useMould(made);
  return thing && <primitive object={thing} {...mesh} />;
}
