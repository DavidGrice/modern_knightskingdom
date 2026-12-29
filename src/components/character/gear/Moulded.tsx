'use client';
// One of the original's own things (lib/rig/moulds.ts), hung in a hand or on a bone.
import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import { loadMould, type Made, type Mould } from '@/lib/rig/moulds';

/** how the meshes of a thing are drawn, where that is not as those of a figure are: with a shadow */
export type MeshProps = Partial<Pick<THREE.Mesh, 'castShadow' | 'onBeforeRender' | 'onAfterRender'>>;

/** One of them to have for oneself (its shape and materials are everybody's); null until it has loaded. (Of another metal it is
 *  seen as it was till then: only another thing is not taken for this one.) */
export function useMould({ mould, metal, grip }: Made): THREE.Mesh | null {
  const [thing, setThing] = useState<{ mould: Mould; mesh: THREE.Mesh } | null>(null);
  useEffect(() => {
    let wanted = true;
    loadMould({ mould, metal, grip })
      .then((first) => { if (wanted) setThing({ mould, mesh: first.clone() }); })
      .catch((e) => console.error(`no ${mould}:`, e));
    return () => { wanted = false; };
  }, [mould, metal, grip]);
  return thing?.mould === mould ? thing.mesh : null;
}

export default function Moulded({ mesh, ...made }: Made & { mesh?: MeshProps }) {
  const thing = useMould(made);
  return thing && <primitive object={thing} {...mesh} />;
}
