'use client';
// The jewels in a weapon, each in its seat (lib/rig/seats.ts).
import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import { OF_STONE, type Jewel } from '@/game/crafting/jewels';
import { loadMould, type Mould } from '@/lib/rig/moulds';
import { loadSet } from '@/lib/rig/seats';
import type { MeshProps } from './Moulded';

function Set({ mould, seat, stone, cut, mesh }: Jewel & { mould: Mould; seat: number; mesh?: MeshProps }) {
  const [set, setSet] = useState<THREE.Mesh | null>(null), { colour } = OF_STONE[stone];
  useEffect(() => {
    let wanted = true;
    // (not before what it sits in: a stone would hang in the air)
    Promise.all([loadSet({ mould, seat, cut, colour }), loadMould({ mould })])
      .then(([made]) => { if (wanted) setSet(made); })
      .catch((e) => console.error(`no ${cut} ${stone} for a ${mould}:`, e));
    return () => { wanted = false; };
  }, [mould, seat, stone, cut, colour]);
  return set && <primitive object={set} {...mesh} />;
}

export default function Jewels({ mould, jewels, mesh }: { mould: Mould; jewels: readonly Jewel[]; mesh?: MeshProps }) {
  // (in another mould they are elsewhere: it is not to be seen with the seats of the one before)
  return jewels.map((jewel, i) => <Set key={`${mould} ${i}`} mould={mould} seat={i} {...jewel} mesh={mesh} />);
}
