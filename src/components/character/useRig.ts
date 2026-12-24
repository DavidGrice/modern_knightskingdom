'use client';
// A brick figure for a component that draws it, or something of it.
import { useEffect, useState } from 'react';
import type { CharacterConfig } from '@/game/types';
import { assembleRiggedMinifig, type RiggedMinifig } from '@/lib/minifigRig';

/** The figure of a look, and another when that changes (its name is no part of it); null until it has been put together. */
export function useRig(look: CharacterConfig | null, height?: number): RiggedMinifig | null {
  const [rig, setRig] = useState<RiggedMinifig | null>(null);
  useEffect(() => {
    let wanted = true;
    if (!look) setRig(null);
    else assembleRiggedMinifig(look, height)
      .then((made) => { if (wanted) setRig(made); })
      .catch((e) => console.error('rig assembly failed', e));
    return () => { wanted = false; };
  }, [look?.headDonor, look?.bodyDonor, look?.armColor, look?.handColor, look?.legColor, look?.hipColor, height]);
  return rig;
}
