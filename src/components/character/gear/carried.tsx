'use client';
// What figures carry of goods: a basket or a hand cart slung behind the hips, a load in the hand, and their supper.
import { Suspense } from 'react';
import { createPortal } from '@react-three/fiber';
import { layOut } from '@/game/data/builds';
import { MODELS } from '@/game/data/dressing';
import { CARRIERS, IN_A_SACK, LOADS, WHEEL } from '@/game/data/gearBuilds';
import type { CarrierTier, ItemId } from '@/game/types';
import type { RiggedMinifig } from '@/lib/minifigRig';
import { UNIT } from '@/lib/scale';
import { Laid } from '@/components/world/Piece';
import PropModel from '@/components/world/PropModel';

/** A carrier, on the hips bone, behind the back: there it is out of the way of the load in the hand, which is when it is
 *  mostly seen. */
export function WornCarrier({ tier }: { tier: CarrierTier }) {
  return (
    <group position={[0, 0, -8 * UNIT]}>
      <Suspense fallback={null}>
        <Laid build={CARRIERS[tier]} />
        {tier === 'cart' && [-1, 1].map((side) => (
          <group key={side} position={[side * 8 * UNIT, 0, 0]} rotation-z={-side * Math.PI / 2}><Laid build={WHEEL} /></group>
        ))}
      </Suspense>
    </group>
  );
}

/** how far over the middle of its ring a hand ends */
const OVER = 2.4 * UNIT;

/** a load, in a hand's grip: resting on the fingers */
export function ResourceProp({ resource }: { resource: ItemId }) {
  const { build, lies } = LOADS[resource] ?? IN_A_SACK, [, long, thick] = layOut(build).size;
  return (
    <group position={lies ? [0, OVER + thick / 2, -long / 2] : [0, OVER, 0]} rotation-x={lies ? Math.PI / 2 : 0}>
      <Suspense fallback={null}><Laid build={build} /></Suspense>
    </group>
  );
}

/** Supper: the original's goblet, which its drinking figures lift to the mouth. */
export function Supper({ rig: { grips } }: { rig: RiggedMinifig }) {
  // (the fingers go round its stem)
  return createPortal(<Suspense fallback={null}><PropModel url={MODELS.goblet.model} position={[0, -5 * UNIT, 0]} /></Suspense>, grips.right);
}
