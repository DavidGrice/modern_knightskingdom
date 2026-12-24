'use client';
// What dresses the places the court keeps: a dais with the throne and the crest banners behind the King, the
// quartermaster's stores round John, both at The King's Approach, and a pennant at either end of the tilt at The Tourney
// Grounds (the tilt itself and the stand are the landscape's own). Real pieces out of the catalogue, but scenery, never
// the player's buildings, and drawn only while he is there.
import { Suspense } from 'react';
import { NPC_KING } from '@/game/data/world';
import { NPC_BY_ID } from '@/game/data/npcs';
import { placeAt, type WorldDestination } from '@/game/data/worlds';
import PropModel from './PropModel';
import { Torch } from './Buildings';
import { Grounded, Pennant } from './SceneDressing';

const AC = '/assets/props/castle_accessories';
const SCEN = '/assets/props/scenery';

type Scoped = { originOffset: { x: number; z: number } };

/** The court in the open air: a stone dais bearing the throne behind the royal pair, who look north, flanked by the Keep
 *  interior's mirrored crest banners and a pair of standing torches. */
function RoyalCourt({ originOffset }: Scoped) {
  return (
    <Suspense fallback={null}>
      <Grounded x={NPC_KING.x} z={NPC_KING.z} originOffset={originOffset}>
        <group position-z={3.2}>
          <mesh position-y={0.2} castShadow receiveShadow>
            <boxGeometry args={[7, 0.4, 3.4]} />
            <meshStandardMaterial color="#8b8b90" roughness={1} />
          </mesh>
          <PropModel url={`${AC}/10_l407900.glb`} height={1.3} position={[0, 0.4, 0.4]} />
          <PropModel url={`${AC}/18_l7196300.glb`} height={1.6} position={[-2.6, 0.4, 0]} />
          <group position={[2.6, 0.4, 0]} scale={[-1, 1, 1]}>
            <PropModel url={`${AC}/18_l7196300.glb`} height={1.6} />
          </group>
          <group position={[-4.6, 0, -1.6]}><Torch /></group>
          <group position={[4.6, 0, -1.6]}><Torch /></group>
        </group>
      </Grounded>
    </Suspense>
  );
}

/** a pennant at either end of the tilt: the red one where the riders come from, the blue one on Richard's side */
const TILT_PENNANTS = [
  { ...placeAt('template-02', 'redPennant'), color: '#b03a2e' },
  { ...placeAt('template-02', 'bluePennant'), color: '#2e5fb0' },
];
function TiltPennants({ originOffset }: Scoped) {
  return TILT_PENNANTS.map(({ x, z, color }) => (
    <Grounded key={color} x={x} z={z} originOffset={originOffset}><Pennant color={color} /></Grounded>
  ));
}

/** John's stores: crates and barrels round him, wherever he stands */
function QuartermasterStores({ originOffset }: Scoped) {
  const { x, z } = NPC_BY_ID.john;
  return (
    <Suspense fallback={null}>
      <Grounded x={x} z={z} originOffset={originOffset}>
        <PropModel url={`${SCEN}/l473800.glb`} height={0.6} position={[-3, 0, -2.5]} yaw={0.4} />
        <PropModel url={`${SCEN}/l301500.glb`} height={0.7} position={[3.5, 0, -1]} yaw={1.2} />
        <PropModel url={`${SCEN}/l248900.glb`} height={0.6} position={[2.5, 0, 2.5]} />
        <PropModel url={`${SCEN}/l248900.glb`} height={0.6} position={[-3.5, 0, 2]} yaw={0.8} />
      </Grounded>
    </Suspense>
  );
}

/** the dressing of `dest`, if it has any: drawn in DestinationScope.tsx's group, which stands at its origin */
export function DestinationCourtDressing({ dest }: { dest: WorldDestination }) {
  if (dest.id === 'template-01') {
    return (
      <>
        <RoyalCourt originOffset={dest.origin} />
        <QuartermasterStores originOffset={dest.origin} />
      </>
    );
  }
  if (dest.id === 'template-02') return <TiltPennants originOffset={dest.origin} />;
  return null;
}
