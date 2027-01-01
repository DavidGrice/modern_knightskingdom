'use client';
// Princess Storm's Battle Dome: a small, dedicated duel arena, distinct from
// Richard's open jousting field. Storm herself is a regular NpcDef (see
// data/npcs.ts) and renders via Npc.tsx, and the ring round her with all that
// stands in it is in game/scenery.ts's list — this is the sand they fight on,
// and who looks on.
import { useRef } from 'react';
import * as THREE from 'three';
import { roundFloor } from '@/game/brickwork/floors';
import { PLATES } from '@/game/brickwork/lay';
import { BATTLE_DOME, STORM_WORLD } from '@/game/data/world';
import { turnOf } from '@/game/data/worlds';
import { useGameStore } from '@/game/store/gameStore';
import { useEnemyStore } from '@/game/combat';
import { playerState } from '@/game/playerState';
import { figureTurn, yawTo } from '@/game/facing';
import RiggedFigure from '../character/RiggedFigure';
import type { FigureLook } from '@/game/types';
import Brickwork from './Brickwork';
import Grounded from './Grounded';
import { ownToWorld, wrapAngle } from '@/lib/math';
import { useWorldFrame } from './useWorldFrame';

/** how all of it is turned with the map of that world */
const TURN = turnOf(STORM_WORLD);
const SAND = roundFloor(PLATES, BATTLE_DOME.radius + 0.4, ['#c9b878', '#d2c283', '#beac6c']);

/** in the red, the green and the gray of the court */
const COURTIER: FigureLook = {
  name: 'A courtier', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
  armColor: 23, handColor: 18, hipColor: 34, legColor: 30,
};

/** Wave 57 (F6) · a courtier at the honour stand, to look at and no more: nobody of the court is to be had for it, and
 *  Storm is the duellist here. `x` and `z` are his place from the ring's middle. He looks at the middle of it, and at the
 *  player while a duel is on (any 'storm' enemy: what CourtTalk.tsx takes for one, too). */
function DuelSpectator({ x, z }: { x: number; z: number }) {
  const group = useRef<THREE.Group>(null);
  const yaw = useRef(0);
  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const dueling = useEnemyStore.getState().enemies.some((e) => e.kind === 'storm');
    const desired = dueling ? yawTo(ownToWorld({ ...BATTLE_DOME, turn: TURN }, x, z), playerState) - TURN : yawTo({ x, z }, { x: 0, z: 0 });
    const diff = wrapAngle(desired - yaw.current);
    yaw.current += diff * Math.min(1, dt * 3);
    g.rotation.y = figureTurn(yaw.current);
  });
  return (
    <group ref={group} position={[x, 0, z]}>
      <RiggedFigure config={COURTIER} clip="anim_r_restpose" />
    </group>
  );
}

export default function BattleDome() {
  // Phase 20: the dome lives at The Sister Keep — mounted only while visiting
  const destination = useGameStore((s) => s.destination);
  if (destination !== STORM_WORLD) return null;

  return (
    <Grounded x={BATTLE_DOME.x} z={BATTLE_DOME.z} yaw={TURN}>
      {/* (a hair under the floor that everybody stands on, and over the grass) */}
      <group position-y={-0.015}><Brickwork of={SAND} /></group>
      <DuelSpectator x={-3.3} z={-0.9} />
    </Grounded>
  );
}
