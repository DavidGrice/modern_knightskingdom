'use client';
// Princess Storm's Battle Dome: a small, dedicated duel arena, distinct from
// Richard's open jousting field. Storm herself is a regular NpcDef (see
// data/npcs.ts) and renders via Npc.tsx — this is just the static ring of
// walls that makes the spot read as its own arena rather than open field.
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BATTLE_DOME, STORM_WORLD } from '@/game/data/world';
import { useGameStore } from '@/game/store/gameStore';
import { useEnemyStore } from '@/game/combat';
import { playerState } from '@/game/playerState';
import { figureTurn, yawTo } from '@/game/facing';
import { defaultLookOf } from '@/game/data/villagerLooks';
import RiggedFigure from '../character/RiggedFigure';
import type { CharacterConfig } from '@/game/types';
import PropModel from './PropModel';
import { Grounded } from './SceneDressing';
import { wrapAngle } from '@/lib/math';
import { ringAngles } from '@/lib/geometry';
import { useWorldFrame } from './useWorldFrame';

const CYL = '/assets/props/cylindrical';
const B = '/assets/props/buildings';

const SEG_COUNT = 22;
// the ring is told in radians from north, growing to the east
const GAP_HALF = 0.35; // left open either side of north: the entrance
/** its turrets: one either side of the entrance, and one at each of its other three sides */
const TURRETS = [-GAP_HALF, GAP_HALF, Math.PI / 2, Math.PI, Math.PI * 1.5];

/** Wave 57 (F6) · a courtier at the honour stand, to look at and no more: nobody of the court is to be had for it, and
 *  Storm is the duellist here. `x` and `z` are his place from the ring's middle. He looks at the bridge there, and at the
 *  player while a duel is on (any 'storm' enemy: what DialoguePanel.tsx takes for one, too). */
function DuelSpectator({ x, z }: { x: number; z: number }) {
  const config = useMemo<CharacterConfig>(() => ({ name: 'A courtier', ...defaultLookOf('battledome_spectator') }), []);
  const group = useRef<THREE.Group>(null);
  const yaw = useRef(0);
  useWorldFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const dueling = useEnemyStore.getState().enemies.some((e) => e.kind === 'storm');
    const desired = dueling ? yawTo({ x: BATTLE_DOME.x + x, z: BATTLE_DOME.z + z }, playerState) : yawTo({ x, z }, { x: 0, z: 0 });
    const diff = wrapAngle(desired - yaw.current);
    yaw.current += diff * Math.min(1, dt * 3);
    g.rotation.y = figureTurn(yaw.current);
  });
  return (
    <group ref={group} position={[x, 0, z]}>
      <RiggedFigure config={config} height={1.75} clip="anim_r_restpose" />
    </group>
  );
}

export default function BattleDome() {
  const angles = useMemo(() => ringAngles(SEG_COUNT, GAP_HALF), []);
  const R = BATTLE_DOME.radius;
  // Phase 20: the dome lives at The Sister Keep — mounted only while visiting
  const destination = useGameStore((s) => s.destination);
  if (destination !== STORM_WORLD) return null;

  return (
    <Grounded x={BATTLE_DOME.x} z={BATTLE_DOME.z}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.015}>
        <circleGeometry args={[R + 0.4, 40]} />
        <meshStandardMaterial color="#c9b878" roughness={1} />
      </mesh>
      {/* stone ring wall — the extraction's "wall section" models are all
          crenellation toppers, not flat panels (see prepare-assets.mjs's
          castle folder), so a plain stone-colored box reads far better here
          than a real mismatched piece; same technique KeepInteriorRoom.tsx
          already uses for its own enclosed walls */}
      {angles.map((angle, i) => (
        <mesh
          key={i}
          position={[Math.sin(angle) * R, 0.9, -Math.cos(angle) * R]}
          rotation-y={-angle}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[2.3, 1.8, 0.4]} />
          <meshStandardMaterial color="#6b6b72" roughness={1} />
        </mesh>
      ))}
      <Suspense fallback={null}>
        {TURRETS.map((angle) => (
          <PropModel
            key={angle}
            url={`${CYL}/00_l306200.glb`}
            height={2.4}
            position={[Math.sin(angle) * R, 0, -Math.cos(angle) * R]}
          />
        ))}
      </Suspense>
      {/* Wave 56 (F3): the duel bridge across the ring's middle, from the entrance to where Storm stands at its south end
          (data/places.ts), and an honour stand of flags, shields and halberds to the west of it. Both as large as they
          were built: the heights are the models' own. */}
      <Suspense fallback={null}>
        <PropModel url={`${B}/oc6095b5.glb`} height={4.27} yaw={-Math.PI / 2} />
        <PropModel url={`${B}/oc6095b4.glb`} height={7.35} position={[-4.5, 0, 0]} yaw={Math.PI / 2} />
      </Suspense>
      <DuelSpectator x={-3.3} z={-0.9} />
    </Grounded>
  );
}
