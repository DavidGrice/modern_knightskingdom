'use client';
// The pieces where somebody works that are more than the bricks they are laid of (game/data/workBuilds.ts): the smithy has a
// fire, the market stall its wares, and on a field something grows.
import { Suspense } from 'react';
import { cropGrowTime } from '@/game/data/derivedStats';
import { STALL_GOODS } from '@/game/data/dressing';
import { LIGHTS } from '@/game/data/lights';
import { fieldAt, HEARTH, RIPE, wheatStage } from '@/game/data/workBuilds';
import { GROW_TIME, useGameStore } from '@/game/store/gameStore';
import Crackle from './Crackle';
import Dressing from './Dressing';
import LabFlame from './LabFlame';
import Piece, { Laid, useLaid } from './Piece';

export function Smithy() {
  const [x, y, z] = HEARTH;
  return (
    <>
      <Piece type="forge" />
      <Suspense fallback={null}>
        <LabFlame height={0.6} position={[x, y, z]} light={LIGHTS.forge} />
        <LabFlame height={0.4} position={[x - 0.5, y, z + 0.15]} light={false} />
        <LabFlame height={0.45} position={[x + 0.45, y, z + 0.1]} light={false} />
      </Suspense>
      <Crackle near={4} />
    </>
  );
}

export function MarketStall() {
  return (
    <>
      <Piece type="market_stall" />
      <Dressing of={STALL_GOODS} />
    </>
  );
}

export function FarmPlot({ id }: { id: string }) {
  const stage = useGameStore((s) => wheatStage(s.plots[id], cropGrowTime(GROW_TIME, s)));
  useLaid(fieldAt(RIPE)); // (it has every model that the others have, so none of them is waited for as the wheat grows)
  return <Laid build={fieldAt(stage)} />;
}
