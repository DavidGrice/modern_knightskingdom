'use client';
// One of Richard's six challenge grounds (game/challengeGrounds/): its field and the hills round it, the road, the groves, and the
// platform of the third. (Its castle, its walls and its camps are with whatever else stands about in a world: game/scenery.ts.)
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FINE, grovesOf, halfOf, LAND_ENDS, landOf, wayInX, woodsOf, type Woods } from '@/game/challengeGrounds/land';
import { PLATE_LONG, PLATE_TOP, PLATFORM, PLATFORM_GROUND, planOf, type RoadPlate } from '@/game/challengeGrounds/plan';
import { platform } from '@/game/challengeGrounds/platform';
import { plateFor } from '@/game/data/road';
import { urlOf, type ModelFile } from '@/game/data/modelSizes';
import type { WorldDestination } from '@/game/data/worlds';
import { useGameStore } from '@/game/store/gameStore';
import { groupBy } from '@/lib/groupBy';
import Brickwork from '../world/Brickwork';
import { InstancedProp } from '../world/InstancedProps';
import { useVisitedGround } from '../world/useGround';
import { Land, Levels, Plain, type Level } from './Land';
import Track from './Track';

/** the road, a batch to each kind of its plates */
function Road({ of }: { of: readonly RoadPlate[] }) {
  const kinds = useMemo(() => [...groupBy(of.map((plate) => ({ ...plate, ...plateFor(plate.mask) })), ({ id }) => id)].map(([id, plates]) => (
    { url: urlOf(`scenery/${id}` as ModelFile), nodes: plates.map(({ x, z, quarters }) => ({ x, y: 0.005, z, yaw: quarters * Math.PI / 2, scale: 1 })) }
  )), [of]);
  return kinds.map(({ url, nodes }) => <Suspense key={url} fallback={null}><InstancedProp url={url} nodes={nodes} casts={false} /></Suspense>);
}

function Trees({ of }: { of: Woods }) {
  return (
    <Suspense fallback={null}>
      <InstancedProp url="/assets/props/scenery/l347100.glb" nodes={of.tall} />
      <InstancedProp url="/assets/props/scenery/l243500.glb" nodes={of.low} />
    </Suspense>
  );
}

/** The slope of the platform's ramp, under its steps: whoever pushes a cart up has it on an even way. */
function Slope() {
  const slope = useMemo(() => {
    const { x, z, halfX, top, ramp: { long, half } } = PLATFORM, east = x - halfX, west = east - long, [north, south] = [z - half, z + half];
    const corners = [west, 0, north, west, 0, south, east, top, south, west, 0, north, east, top, south, east, top, north];
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  }, []);
  return <mesh geometry={slope} visible={false} />;
}

const HALF = PLATE_LONG / 2;
/** what is ground there beside the land: the road, and the top of the platform */
function levelsOf(ground: string): Level[] {
  const levels = planOf(ground).road.map(({ x, z }) => ({ x0: x - HALF, z0: z - HALF, x1: x + HALF, z1: z + HALF, y: PLATE_TOP })), { x, z, halfX, halfZ, top } = PLATFORM;
  return ground === PLATFORM_GROUND ? [...levels, { x0: x - halfX, z0: z - halfZ, x1: x + halfX, z1: z + halfZ, y: top }] : levels;
}

export default function ChallengeGround({ dest: { id } }: { dest: WorldDestination }) {
  const ground = useRef<THREE.Group>(null), plot = useGameStore((s) => s.claimedWorlds[id]);
  useVisitedGround(id, ground);
  const half = halfOf(id), landAt = landOf(id), { road, roadEnd } = planOf(id), levels = useMemo(() => levelsOf(id), [id]);
  const wayIn = useMemo(() => { const at = wayInX(id); return (along: number): [number, number] => [at(roadEnd - along), roadEnd - along]; }, [id, roadEnd]);
  const hasPlatform = id === PLATFORM_GROUND;
  return (
    <>
      <group name="ground" ref={ground}>
        <Land half={half} fine={FINE} heightAt={landAt} />
        <Levels of={levels} />
        {hasPlatform && <Slope />}
      </group>
      <Plain half={half} y={LAND_ENDS} />
      <Track middle={wayIn} long={half + roadEnd - 1} heightAt={landAt} broad={2.4} />
      <Road of={road} />
      {hasPlatform && <group name="the platform" position={[PLATFORM.x, 0, PLATFORM.z]}><Brickwork of={platform()} /></group>}
      <group name="the woods">
        <Trees of={woodsOf(id).hills} />
        <Trees of={grovesOf(id, plot)} />
      </group>
    </>
  );
}
