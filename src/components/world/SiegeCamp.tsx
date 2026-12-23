'use client';
// G-16b · the siege of an outlaw band's stronghold (game/strongholdSiege.ts), in the world: its runner, and its camp.
//
// SiegeRunner ticks the siege, as HideoutAssaultRunner.tsx ticks the storm — mounted beside it in GameWorld.tsx whatever
// the player's destination, since a siege left on would hold every home raid (it is a major event), and it is the tick
// that sees him gone and ends it. Its state is module state: a remount does not reset it.
//
// SiegeCamp draws the camp while the player is at the siege's destination, in absolute coordinates beside
// DestinationScope's group, as HideoutCamp.tsx draws the band's: its banner (the pennant the tourney field flies, in the
// player's blue), a tent (the crews' — where they are hired) and a stack of shot behind its marker, and at each copy a hired crew mans, a mercenary standing
// at its crew's stand-off, facing the gate — a figure of the generic good minifig (minifiggenericgood00, the crypt's
// captive's look) at rest, no agent: nothing at a destination engages him (G-33a's). The copies themselves are placed
// pieces, drawn by DestinationScope.
import { Suspense, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '@/game/store/gameStore';
import { TENT_OUT, TENT_SIDE, crewSpots, tickSiege } from '@/game/strongholdSiege';
import { siegeAt } from '@/game/siegeCamp';
import { useRafPoll } from '@/components/hud/useRafPoll';
import type { CharacterConfig } from '@/game/types';
import RiggedFigure from '../character/RiggedFigure';
import { Pennant } from './SceneDressing';
import { Tent } from './HideoutCamp';

/** a hired crew's look: the generic good minifig, in plain working colours */
const CREW: CharacterConfig = {
  name: 'Mercenary', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
  armColor: 34, handColor: 18, legColor: 38, hipColor: 34,
};

export function SiegeRunner() {
  useFrame((_, dt) => {
    if (useGameStore.getState().paused) return;
    tickSiege(dt);
  });
  return null;
}

/** the camp's shot: stone balls stacked in a pyramid, as Cannonballs.tsx draws one in flight */
function Shot() {
  const balls: [number, number, number][] = [];
  for (let layer = 0; layer < 3; layer++) {
    const n = 3 - layer;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      balls.push([(i - (n - 1) / 2) * 0.38, 0.18 + layer * 0.31, (j - (n - 1) / 2) * 0.38]);
    }
  }
  return (
    <group>
      {balls.map((p, k) => (
        <mesh key={k} position={p} castShadow>
          <sphereGeometry args={[0.18, 10, 10]} />
          <meshStandardMaterial color="#2c2c32" roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export default function SiegeCamp() {
  const destination = useGameStore((s) => s.destination);
  // the siege and its crews are module state: looked at four times a second, drawn again as they change
  const [, setKey] = useState('');
  useRafPoll(250, () => {
    const s = siegeAt(useGameStore.getState().destination);
    setKey(s ? `${s.stage}:${crewSpots(s.destination).map((c) => c.id).join(',')}` : '');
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
          <Shot />
        </group>
      </group>
      <Suspense fallback={null}>
        {crewSpots(destination).map((c) => (
          // a figure's face is +z, a placed yaw's 0 is +z: he faces the gate down his engine's aim
          <group key={c.id} position={[c.x, c.y, c.z]} rotation-y={c.yaw}>
            <RiggedFigure config={CREW} height={1.7} clip="anim_r_restpose" />
          </group>
        ))}
      </Suspense>
    </>
  );
}
