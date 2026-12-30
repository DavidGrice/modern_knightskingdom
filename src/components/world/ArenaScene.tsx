'use client';
// The Endless Arena: its floor, its wall and its gate, laid of bricks in the colours of the ring that is fought in
// (game/brickwork/arena.ts), and what is in that one alone, water or lava.
//
// Unlike BattleDome (which rides a host Template's own terrain height), this is a standalone destination —
// TemplateWorld.tsx mounts it in place of a baked scene, as it does DungeonScene.tsx for the other non-baked destination,
// the Sealed Crypt.
import { Suspense, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ARENA_ENVS, arenaState, type ArenaEnvId } from '@/game/arena';
import { buildsOf, EDGE, FACE, floorOf, GATE_AT, LAVA, ONTO_THE_WALL, POOLS, TOWERS, WALLS } from '@/game/brickwork/arena';
import { STUD } from '@/game/brickwork/floors';
import { LIGHTS } from '@/game/data/lights';
import { Levels, type Level } from '../places/Land';
import Water from '../places/Water';
import Brickwork, { makeReady } from './Brickwork';
import Dressing from './Dressing';
import { InstancedLaid, type Look } from './InstancedProps';
import { Gate } from './MovingPieces';
import Shine from './Shine';
import { useVisitedGround } from './useGround';

/** everybody stands on the bricks of the floor */
const GROUND: Level[] = [{ x0: -EDGE, z0: -EDGE, x1: EDGE, z1: EDGE, y: 0 }];

/** what lava is of: it is bright by itself */
const MOLTEN: Look = { material: new THREE.MeshBasicMaterial({ toneMapped: false }), renderOrder: 0 };

/** a few pools of it inside the ring: their glow is on whoever fights beside them */
const LavaPools = () => (
  <>
    <Brickwork of={LAVA} look={MOLTEN} />
    {POOLS.map(({ x, z }, i) => <Shine key={i} light={LIGHTS.lava} position={[x, 1.2, z]} />)}
  </>
);

/** where the water stands, knee deep, all the way to the wall: its middle is not where one starts, as what lies right under one's eyes is drawn without its ripples */
const FLOOD: [x: number, y: number, z: number] = [0.1, 0.3, 0.1];

export default function ArenaScene({ envId: initialEnvId }: { envId: ArenaEnvId | null }) {
  // Wave 43 (A5) — TemplateWorld.tsx passes `envId` as a plain prop, read
  // only whenever TemplateWorldRoot itself happens to re-render (its own
  // effect deps are `[destId]`/`claimedWorlds[destId]`, neither of which
  // changes on a mid-run mutator swap — see the swap in game/arena.ts's
  // tickArena). arenaState.env is a plain mutable leaf-module field, not Zustand
  // state, so nothing upstream re-renders on a bare reassignment of it.
  // Polling it here on a `useFrame` throttle is the in-Canvas equivalent of
  // what the HUD does outside the Canvas (components/hud/useReading.ts) for
  // the same kind of non-reactive leaf-module read —
  // `setEnvId` only actually re-renders on the rare frame a swap really
  // happened, since React bails out on an unchanged value otherwise. The
  // `initialEnvId` prop still supplies the correct value at mount (and stays
  // the single source of truth for every OTHER destination, since this
  // component only ever renders for the arena).
  const ground = useRef<THREE.Group>(null);
  useVisitedGround('arena', ground);
  const [envId, setEnvId] = useState(initialEnvId);
  const pollT = useRef(0);
  useMemo(() => { for (const { id } of ARENA_ENVS) makeReady(floorOf(id)); }, []);
  useFrame((_, dt) => {
    pollT.current += dt;
    if (pollT.current < 0.5) return;
    pollT.current = 0;
    if (arenaState.env !== envId) setEnvId(arenaState.env);
  });
  const ring = envId ?? 'earth', { walls, tower } = buildsOf(ring);

  return (
    <group>
      <group ref={ground}><Levels of={GROUND} /></group>
      <Brickwork of={floorOf(ring)} />
      {ring === 'lava' && <LavaPools />}
      {ring === 'water' && <Water at={FLOOD} w={2 * (FACE + STUD)} />}
      <Suspense fallback={null}>
        {walls.map((build, way) => <InstancedLaid key={way} build={build} nodes={WALLS[way]} frustumCulled />)}
        <InstancedLaid build={tower} nodes={TOWERS} frustumCulled />
        <group position={[GATE_AT.x, 0, GATE_AT.z]}><Gate type="gatehouse" open={false} /></group>
      </Suspense>
      <Dressing of={ONTO_THE_WALL(ring)} />
    </group>
  );
}
