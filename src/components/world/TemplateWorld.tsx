'use client';
// The place the player is visiting, drawn while he is there and not before: its landscape (a bake, see
// game/templateBake.ts; the Crypt and the arena draw their own), the light over it, and his flag on the plot he has
// claimed.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { forgetModel, useModel } from '@/game/models';
import { useGameStore } from '@/game/store/gameStore';
import { TEMPLATE_ARRIVAL_SPAWN, WORLD_DESTINATION_BY_ID, type WorldDestination } from '@/game/data/worlds';
import { arenaState } from '@/game/arena';
import { visitedBake } from '@/game/templateBake';
import { destinationGroundY, getMountedRegion, homeGroundY, sampleTemplateGroundY, visitedValley } from '@/game/ground';
import DungeonScene from './DungeonScene';
import ArenaScene from './ArenaScene';
import { useGroundVersion, useVisitedGround } from './useGround';
import { exposeDebug } from '@/lib/debugHooks';
import { disposeObject3D } from '@/lib/disposeObject3D';

function Bake({ dest }: { dest: WorldDestination }) {
  const scene = useModel(dest.model);
  const { land, trees } = useMemo(() => visitedBake(scene, dest), [scene, dest]);
  const ground = useRef<THREE.Group>(null);
  useVisitedGround(dest.id, ground);
  useLayoutEffect(() => { useGameStore.getState().bringPlotIn(dest.id); }, [dest.id]);
  // A place he leaves lets go of all it had on the graphics card (some 1.7 MB of it stayed there after every visit once:
  // lib/disposeObject3D.ts), and of its file: a journey round the realm would keep every one of them.
  useEffect(() => () => {
    disposeObject3D(land);
    disposeObject3D(trees);
    forgetModel(dest.model);
  }, [land, trees, dest.model]);
  const hasValley = dest.id in TEMPLATE_ARRIVAL_SPAWN;
  return (
    <>
      {/* the ground there, and nothing else: whoever walks into anything in here stands on top of it */}
      <group ref={ground}>
        <primitive object={land} />
        {!hasValley && <Grass y={0} reach={dest.radius} />}
      </group>
      <primitive object={trees} />
      {hasValley && <GrassBelow dest={dest} />}
    </>
  );
}

const DISC_SIDES = 24;
/** A level field of grass reaching `reach` metres every way from the middle. A challenge ground's bake is an island in it,
 *  and it is the ground there past the island's edge. */
function Grass({ y, reach }: { y: number; reach: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow>
      {/* drawn with straight sides, whose middles lie nearer than its corners */}
      <circleGeometry args={[(reach + 4) / Math.cos(Math.PI / DISC_SIDES), DISC_SIDES]} />
      <meshStandardMaterial color="#4c7a3a" roughness={1} />
    </mesh>
  );
}

/** Grass to look at, below the lowest ground of a valley: between the valley and the mountains round it the landscapes
 *  have gaps, some a hundred metres wide, with nothing beneath. */
function GrassBelow({ dest }: { dest: WorldDestination }) {
  useGroundVersion(); // there is no valley before the ground is laid
  const valley = visitedValley(dest.id);
  if (!valley) return null;
  const { minX, maxX, minZ, maxZ } = valley.bounds, { x, z } = dest.origin;
  return <Grass y={valley.lowest - 0.3} reach={Math.hypot(Math.max(x - minX, maxX - x), Math.max(z - minZ, maxZ - z))} />;
}

/** a pole and a pennant, at the middle of the plot he has claimed */
function ClaimFlag({ x, z, groundY }: { x: number; z: number; groundY: number }) {
  return (
    <group position={[x, groundY, z]}>
      <mesh position-y={1.1} castShadow>
        <cylinderGeometry args={[0.04, 0.05, 2.2, 6]} />
        <meshStandardMaterial color="#6b4a2a" roughness={1} />
      </mesh>
      <mesh position={[0.32, 1.9, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.6, 0.4]} />
        <meshStandardMaterial color="#e8c141" side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function TemplateWorldRoot({ dest }: { dest: WorldDestination }) {
  const claim = useGameStore((s) => s.claimedWorlds[dest.id]);
  const at = [dest.origin.x, 0, dest.origin.z] as const;
  // built anew on every visit, with a light of its own, and no plot in it to claim
  if (dest.id === 'dungeon') return <group position={at}><DungeonScene /></group>;
  if (dest.id === 'arena') return <group position={at}><ArenaScene envId={arenaState.env} /></group>;
  return (
    <group position={at}>
      {/* the sun was set for the homestead: out here whole mountainsides face away from it */}
      <hemisphereLight args={['#dfe8ff', '#3d6b2f', 4]} />
      <ambientLight intensity={3} />
      <Bake key={dest.id} dest={dest} />
      {claim && <ClaimFlag x={claim.x - dest.origin.x} z={claim.z - dest.origin.z} groundY={claim.groundY} />}
    </group>
  );
}

// debug/test access only: a live check asks the ground itself how high it is
exposeDebug('__kkworld', {
  sampleTemplateGroundY, destinationGroundY, getMountedRegion, homeGroundY, visitedValley,
});

export default function TemplateWorld() {
  const destination = useGameStore((s) => s.destination);
  const dest = destination ? WORLD_DESTINATION_BY_ID[destination] : null;
  return dest ? <TemplateWorldRoot dest={dest} /> : null;
}
