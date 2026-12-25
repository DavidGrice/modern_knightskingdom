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
import type { FigureLook } from '@/game/types';
import PropModel from './PropModel';
import { Grounded } from './SceneDressing';
import { wrapAngle } from '@/lib/math';
import { ringAngles } from '@/lib/geometry';
import { useWorldFrame } from './useWorldFrame';

const B = '/assets/props/buildings';

const STONE = '#6b6b72';
const SEG_COUNT = 22;
// the ring is told in radians from north, growing to the east
const GAP_HALF = 0.35; // left open either side of north: the entrance
/** the posts in it: one either side of the entrance, and one at each of its other three sides */
const POSTS = [-GAP_HALF, GAP_HALF, Math.PI / 2, Math.PI, Math.PI * 1.5];

/** A post, half as high again as a man, with one of the original's pennants on it. (Its pole stands 0.54 m to the west of the
 *  middle of the model.) */
function Post() {
  return (
    <group>
      <mesh position-y={1.2} castShadow receiveShadow>
        <cylinderGeometry args={[0.42, 0.48, 2.4, 14]} />
        <meshStandardMaterial color={STONE} roughness={1} />
      </mesh>
      <mesh position-y={2.49} castShadow receiveShadow>
        <cylinderGeometry args={[0.58, 0.58, 0.18, 14]} />
        <meshStandardMaterial color={STONE} roughness={1} />
      </mesh>
      <Suspense fallback={null}>
        <PropModel url="/assets/props/castle_accessories/06_l449500.glb" position={[0.54, 2.58, 0]} />
      </Suspense>
    </group>
  );
}

/** Wave 57 (F6) · a courtier at the honour stand, to look at and no more: nobody of the court is to be had for it, and
 *  Storm is the duellist here. `x` and `z` are his place from the ring's middle. He looks at the bridge there, and at the
 *  player while a duel is on (any 'storm' enemy: what DialoguePanel.tsx takes for one, too). */
function DuelSpectator({ x, z }: { x: number; z: number }) {
  const config = useMemo<FigureLook>(() => ({ name: 'A courtier', ...defaultLookOf('battledome_spectator') }), []);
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
      <RiggedFigure config={config} clip="anim_r_restpose" />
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
          <meshStandardMaterial color={STONE} roughness={1} />
        </mesh>
      ))}
      {POSTS.map((angle) => (
        <group key={angle} position={[Math.sin(angle) * R, 0, -Math.cos(angle) * R]}><Post /></group>
      ))}
      {/* Wave 56 (F3): the duel bridge across the ring's middle, from the entrance to where Storm stands at its south end
          (data/places.ts), and an honour stand of flags, shields and halberds to the west of it. */}
      <Suspense fallback={null}>
        <PropModel url={`${B}/oc6095b5.glb`} yaw={-Math.PI / 2} />
        <PropModel url={`${B}/oc6095b4.glb`} position={[-4.5, 0, 0]} yaw={Math.PI / 2} />
      </Suspense>
      <DuelSpectator x={-3.3} z={-0.9} />
    </Grounded>
  );
}
