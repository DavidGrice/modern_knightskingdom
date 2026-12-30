'use client';
// The landscape of the place the player is visiting, drawn while they are there and not before: a bake (game/templateBake.ts),
// a place the game has laid itself (components/places/), or what the Crypt and the arena draw of their own. (What stands about
// in it is Scenery.tsx's, the light over it DayNight.tsx's.)
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentType, type Ref } from 'react';
import * as THREE from 'three';
import { forgetModel, useModel } from '@/game/models';
import { useGameStore } from '@/game/store/gameStore';
import { isOpenWorld, isOwnPlace, WORLD_DESTINATION_BY_ID, type WorldDestination } from '@/game/data/worlds';
import { arenaState } from '@/game/arena';
import { layWoods } from '@/game/atlas/atlas';
import { visitedBake } from '@/game/templateBake';
import { destinationGroundY, getMountedRegion, homeGroundY, sampleTemplateGroundY, visitedValley } from '@/game/ground';
import JewelDeeps from '../places/JewelDeeps';
import QueensGardens from '../places/QueensGardens';
import DungeonScene from './DungeonScene';
import ArenaScene from './ArenaScene';
import { useVisitedGround } from './useGround';
import { exposeDebug } from '@/lib/debugHooks';
import { disposeObject3D } from '@/lib/disposeObject3D';

function Bake({ dest }: { dest: WorldDestination }) {
  const scene = useModel(dest.model);
  const { land, rest, trees } = useMemo(() => visitedBake(scene, dest), [scene, dest]);
  const ground = useRef<THREE.Group>(null);
  useVisitedGround(dest.id, ground);
  useLayoutEffect(() => { useGameStore.getState().bringPlotIn(dest.id); }, [dest.id]);
  useLayoutEffect(() => { layWoods(dest.id, trees); }, [dest.id, trees]);
  // A place they leave lets go of all it had on the graphics card (some 1.7 MB of it stayed there after every visit once:
  // lib/disposeObject3D.ts), and of its file: a journey round the realm would keep every one of them.
  useEffect(() => () => {
    disposeObject3D(land);
    disposeObject3D(rest);
    forgetModel(dest.model);
  }, [land, rest, dest.model]);
  return (
    <>
      {/* the ground there, and nothing else: whoever walks into anything in here stands on top of it */}
      <group ref={ground}>
        <primitive object={land} />
        {!isOpenWorld(dest.id) && <Field reach={dest.radius} />}
      </group>
      <primitive object={rest} />
    </>
  );
}

const DISC_SIDES = 24;
/** A level field of grass reaching `reach` metres every way from the middle. A challenge ground's bake is an island in it,
 *  and it is the ground there past the island's edge. */
function Field({ reach }: { reach: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      {/* drawn with straight sides, whose middles lie nearer than its corners */}
      <circleGeometry args={[(reach + 4) / Math.cos(Math.PI / DISC_SIDES), DISC_SIDES]} />
      <meshLambertMaterial color="#4c7a3a" />
    </mesh>
  );
}

/** the places the game has laid itself */
const OWN: Record<string, ComponentType<{ ground: Ref<THREE.Group>; over: Ref<THREE.Group> }>> = { 'queens-gardens': QueensGardens, 'jewel-deeps': JewelDeeps };

function OwnPlace({ id }: { id: string }) {
  const ground = useRef<THREE.Group>(null), over = useRef<THREE.Group>(null), Place = OWN[id];
  useVisitedGround(id, ground, over);
  return <Place ground={ground} over={over} />;
}

function TemplateWorldRoot({ dest }: { dest: WorldDestination }) {
  const at = [dest.origin.x, 0, dest.origin.z] as const;
  // built anew on every visit, and with no plot in it to claim
  if (dest.id === 'dungeon') return <group position={at}><DungeonScene /></group>;
  if (dest.id === 'arena') return <group position={at}><ArenaScene envId={arenaState.env} /></group>;
  if (isOwnPlace(dest.id)) return <group position={at}><OwnPlace key={dest.id} id={dest.id} /></group>;
  return <group position={at}><Bake key={dest.id} dest={dest} /></group>;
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
