'use client';
// G-16b · the siege of an outlaw band's stronghold (game/strongholdSiege.ts), in the world: its runner, and its camp.
//
// SiegeRunner ticks the siege, as HideoutAssaultRunner.tsx ticks the storm — mounted beside it in GameWorld.tsx whatever
// the player's destination, since a siege left on would hold every home raid (it is a major event), and it is the tick
// that sees him gone and ends it. Its state is module state: a remount does not reset it.
//
// SiegeCamp draws the camp while the player is at the siege's destination, in absolute coordinates beside
// DestinationScope's group, as HideoutCamp.tsx draws the band's: its banner (the pennant the tourney field flies, in the
// player's blue), a tent (the crews' — where they are hired) and a pile of shot behind its marker, and at each copy a
// hired crew works, a mercenary in its crew's place, facing the gate: a figure of the generic good minifig
// (minifiggenericgood00, the crypt's captive's look) at rest, no agent: nothing at a destination engages him (G-33a's).
// The copies themselves are placed pieces, drawn by DestinationScope.
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { BUILDABLE_BY_ID, heightOf } from '@/game/data/buildables';
import { engineAt } from '@/game/engines';
import { figureTurn } from '@/game/facing';
import { useGameStore } from '@/game/store/gameStore';
import { TENT_OUT, TENT_SIDE, manAt, mannedCopies, tickSiege } from '@/game/strongholdSiege';
import { siegeAt } from '@/game/siegeCamp';
import { useRafPoll } from '@/components/hud/useRafPoll';
import type { FigureLook, PlacedBuilding } from '@/game/types';
import { ON_A_SEAT, UNDER_THE_SEAT } from '@/lib/rig/stances';
import RiggedFigure from '../character/RiggedFigure';
import { loadOf } from './engineInView';
import { useNormalizedProp } from './PropModel';
import { Pennant } from './SceneDressing';
import { Tent } from './HideoutCamp';
import { useWorldFrame } from './useWorldFrame';

/** a hired crew's look: the generic good minifig, in plain working colours */
const CREW: FigureLook = {
  name: 'Mercenary', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
  armColor: 34, handColor: 18, legColor: 38, hipColor: 34,
};

export function SiegeRunner() {
  useWorldFrame((_, dt) => tickSiege(dt));
  return null;
}

/** The camp's shot is what the Stone Thrower throws: a round stone, so thick and so long (metres). Two rows of them lie
 *  end to end, piled up three, two and one. */
const THROWER = 'oc6096-3', THICK = 0.4, LONG = 0.56;
const PILE = [-0.5, 0.5].flatMap((row) => [3, 2, 1].flatMap((many, layer) => (
  Array.from({ length: many }, (_, i): [number, number, number] => (
    [(i - (many - 1) / 2) * THICK, THICK / 2 + layer * THICK * Math.sin(Math.PI / 3), row * LONG]
  ))
)));
function Shot() {
  const model = useNormalizedProp(BUILDABLE_BY_ID[THROWER].model!, heightOf(THROWER));
  const stones = useMemo(() => PILE.map(() => loadOf({ type: THROWER, nth: 0, scale: 1 }, model)), [model]);
  return stones.map((stone, i) => <primitive key={i} object={stone} position={PILE[i]} />);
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
  const [, setKey] = useState('');
  useRafPoll(250, () => {
    const s = siegeAt(useGameStore.getState().destination);
    setKey(s ? `${s.stage}:${mannedCopies(s.destination).map((b) => b.id).join(',')}` : '');
  });
  const s = siegeAt(destination);
  if (!s) return null;
  // the camp's +z the way out from the gate: a quarter turn round from the banner's side of the marker
  const out = Math.atan2(-(s.banner.z - s.camp.z), s.banner.x - s.camp.x);
  return (
    <>
      <group position={[s.banner.x, s.banner.y, s.banner.z]}>
        <Pennant color="#2f5fb3" />
      </group>
      <group position={[s.camp.x, s.camp.y, s.camp.z]} rotation-y={out}>
        <group position={[-TENT_SIDE, 0, TENT_OUT]} rotation-y={Math.PI}>
          <Tent color="#c9b48a" />
        </group>
        <group position={[2.2, 0, 3.2]}>
          <Suspense fallback={null}><Shot /></Suspense>
        </group>
      </group>
      {mannedCopies(destination).map((b) => (
        <Suspense key={b.id} fallback={null}><HiredMan copy={b} /></Suspense>
      ))}
    </>
  );
}
