'use client';
// G-16b · the siege of an outlaw band's stronghold (game/strongholdSiege.ts), in the world: its runner, and its hired men.
//
// SiegeRunner ticks the siege, as HideoutAssaultRunner.tsx ticks the storm — mounted beside it in GameWorld.tsx whatever
// the player's destination, since a siege left on would hold every home raid (it is a major event), and it is the tick
// that sees him gone and ends it. Its state is module state: a remount does not reset it.
//
// SiegeCamp draws, while the player is at the siege's destination, a mercenary at each copy that a hired crew works, in its
// crew's place, facing the gate: a figure of the generic good minifig (minifiggenericgood00, the crypt's captive's look)
// at rest, no agent: nothing at a destination engages him (G-33a's). The camp itself (its banner, the tent where crews are
// hired, a pile of shot) is in game/scenery.ts's list, and the copies are placed pieces, drawn by DestinationScope.
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { tickCastleSiege } from '@/game/castleSiege';
import { engineAt } from '@/game/engines';
import { figureTurn } from '@/game/facing';
import { useGameStore } from '@/game/store/gameStore';
import { tellTheEnd, tickLastBattle } from '@/game/lastBattle';
import { manAt, mannedCopies, tickSiege } from '@/game/strongholdSiege';
import { useRafPoll } from '@/components/hud/useRafPoll';
import type { FigureLook, PlacedBuilding } from '@/game/types';
import { ON_A_SEAT, UNDER_THE_SEAT } from '@/lib/rig/stances';
import RiggedFigure from '../character/RiggedFigure';
import { useWorldFrame } from './useWorldFrame';

/** a hired crew's look: the generic good minifig, in plain working colours */
const CREW: FigureLook = {
  name: 'Mercenary', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
  armColor: 34, handColor: 18, legColor: 38, hipColor: 34,
};

export function SiegeRunner() {
  useWorldFrame((_, dt) => {
    tickSiege(dt);
    tickCastleSiege(dt);
    tickLastBattle(dt);
    tellTheEnd(useGameStore.getState());
  });
  return null;
}

/** The hired man at the engine `copy`, who looks at the gate, and goes round with the engine if that takes his place along */
function HiredMan({ copy }: { copy: PlacedBuilding }) {
  const man = useRef<Group>(null);
  const [{ stands }, { seated }] = useMemo(() => {
    const engine = engineAt(copy);
    return [engine, manAt(engine)] as const;
  }, [copy]);
  const keepAtIt = () => {
    const { x, y, z } = manAt(engineAt(copy));
    man.current?.position.set(x, seated ? y - UNDER_THE_SEAT : y, z);
  };
  useLayoutEffect(keepAtIt);
  useWorldFrame(keepAtIt);
  return (
    <group ref={man} rotation-y={figureTurn(stands)}>
      <RiggedFigure config={CREW} clip="anim_r_restpose" stance={seated ? ON_A_SEAT : null} />
    </group>
  );
}

export default function SiegeCamp() {
  const destination = useGameStore((s) => s.destination);
  // the siege and its crews are module state: looked at four times a second, drawn again as they change
  const [, look] = useState('');
  useRafPoll(250, () => look(mannedCopies(useGameStore.getState().destination).map((b) => b.id).join()));
  return mannedCopies(destination).map((b) => (
    <Suspense key={b.id} fallback={null}><HiredMan copy={b} /></Suspense>
  ));
}
