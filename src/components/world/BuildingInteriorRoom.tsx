'use client';
// Generalised interiors (2026-07-30), replacing the old KeepInteriorRoom.tsx.
// Any building with an entry in data/interiors.ts gets a sealed room here,
// rendered at its own pocket position (data/interiors.ts's pocketFor) while
// `st.interior` names it — same shape the Grand Keep's great hall always
// used: teleport in/out, no walk-in door, invisible from anywhere but
// inside. Its walls, its furniture and its light are that entry's: there is
// nothing here for any one room.
import { Suspense, useRef } from 'react';
import * as THREE from 'three';
import { INTERIORS, WALLS_OUT, pocketFor, type InteriorDef } from '@/game/data/interiors';
import { INTERIOR_RESIDENTS, type InteriorResident } from '@/game/data/npcs';
import { useGameStore } from '@/game/store/gameStore';
import { NORTH, atPost, figureTurn, keepWatch } from '@/game/facing';
import { isJail } from '@/game/data/buildables';
import { cellSpots } from '@/game/indoors';
import { FOOTING } from '@/game/playerPhysics/floor';
import { STEP_UP } from '@/game/playerPhysics/body';
import { playerState } from '@/game/playerState';
import { lookOf } from '@/game/prisoners/rules';
import { topUnder } from '@/game/solidGeometry';
import { furnitureOf } from '@/game/solids';
import type { FigureLook, PlacedBuilding } from '@/game/types';
import Dressing from './Dressing';
import RiggedFigure from '../character/RiggedFigure';
import { useWorldFrame } from './useWorldFrame';

/** how thick the floor is that lies on the meadow the room stands in, and what is in the room on it (metres) */
const FLOOR = 0.02;

function Walls({ def }: { def: InteriorDef }) {
  const [width, height, depth] = [(def.halfX + WALLS_OUT) * 2, def.height, (def.halfZ + WALLS_OUT) * 2];
  return (
    <group>
      {/* one sealed shell: double-sided so it reads as stone walls/ceiling
          from inside and a solid annex from outside */}
      <mesh position={[0, height / 2, 0]} receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#6b6b72" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, FLOOR / 2, 0]} receiveShadow>
        <boxGeometry args={[width, FLOOR, depth]} />
        <meshStandardMaterial color="#9a8a68" roughness={0.9} />
      </mesh>
    </group>
  );
}

// Wave 45 (B3): the resident quest-giver standing inside whichever instance
// of this building type is currently entered — INTERIOR_RESIDENTS
// (data/npcs.ts) is keyed by TYPE, not this specific building's own id, so
// the same Corwin/Cutter/Perrin/Aldous appears no matter which physical
// Storehouse/Jail Cell/Watch Tower/Jewel Tower the player just walked into
// (see that table's own header comment for why). `localX`/`localZ`/`yaw`
// are the SAME numbers findTarget's own interact-range check (game/interaction/) uses, so
// the rendered figure and the "Talk to X" prompt can never drift apart.
const ResidentFigure = ({ resident: { npc, localX, localZ, yaw }, pocket }: { resident: InteriorResident; pocket: Spot }) => (
  <Occupant look={npc.config} at={{ x: pocket.x + localX, z: pocket.z + localZ }} pocket={pocket} yaw={yaw} />
);

interface Spot { x: number; z: number }

/** somebody who stands in the room, `up` on what is under them there, and looks the way they look, or at the player */
function Occupant({ look, at, up = 0, pocket, yaw }: { look: FigureLook; at: Spot; up?: number; pocket: Spot; yaw: number }) {
  const group = useRef<THREE.Group>(null);
  const watch = useRef(atPost(yaw));
  useWorldFrame((_, dt) => {
    keepWatch(watch.current, { ...at, yaw }, playerState, dt);
    if (group.current) group.current.rotation.y = figureTurn(watch.current.yaw);
  });
  return (
    <Suspense fallback={null}>
      <group ref={group} position={[at.x - pocket.x, up, at.z - pocket.z]} rotation-y={figureTurn(yaw)}>
        <RiggedFigure config={look} clip="anim_r_restpose" lodExempt />
      </group>
    </Suspense>
  );
}

/** whoever is locked up in here */
function Prisoners({ jail, pocket }: { jail: PlacedBuilding; pocket: Spot }) {
  const prisoners = useGameStore((s) => s.prisoners).filter((p) => p.jail === jail.id), spots = cellSpots(jail);
  const under = ({ x, z }: Spot) => Math.max(0, topUnder(furnitureOf(jail), x, z, FOOTING, STEP_UP));
  return prisoners.slice(0, spots.length).map((p, i) => <Occupant key={p.id} look={lookOf(p)} at={spots[i]} up={under(spots[i])} pocket={pocket} yaw={NORTH} />);
}

export default function BuildingInteriorRoom() {
  const interior = useGameStore((s) => s.interior);
  const buildings = useGameStore((s) => s.buildings);
  const building = interior ? buildings.find((b) => b.id === interior) ?? null : null;
  const def = building ? INTERIORS[building.type] : null;
  // manual occlusion: a sealed, windowless pocket room is invisible from
  // anywhere but inside it, so the whole thing — shell included — only
  // mounts while the player actually is (see this file's own header for why
  // that's a safe simplification of the Keep's old "walls always on" rule)
  if (!building || !def) return null;
  const pocket = pocketFor(building.type, building.id);
  const resident = INTERIOR_RESIDENTS[building.type];
  return (
    <group position={[pocket.x, 0, pocket.z]}>
      <Walls def={def} />
      <ambientLight {...def.glow} />
      <group position-y={FLOOR}>
        <Dressing of={def.furniture} />
        {isJail(building.type) && <Prisoners jail={building} pocket={pocket} />}
        {resident && <ResidentFigure key={building.id} resident={resident} pocket={pocket} />}
      </group>
    </group>
  );
}
