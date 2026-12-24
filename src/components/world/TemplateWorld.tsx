'use client';
// Renders the currently-visited template world: a merged bake of one of the
// nine original 2000-game diorama scenes (see game/data/worlds.ts), lazily
// mounted only while the player is actually there. Unlike individual catalog
// parts (see PropModel's doc comment), these whole-map bakes come out of a
// different exporter (export_textured.py, not the per-part pipeline). Scale
// uses a single fixed constant for the whole set rather than a per-instance
// target height, since these are baked multi-object scenes and
// height-matching would badly distort a naturally flat one (template-09's
// open field has almost no vertical extent at all).
//
// FLIPPED-BAKE FIX (2026-08-04): despite this file's earlier assumption that
// these bakes were "already right-side-up," a live user report ("green
// textures are underneath where we spawn") plus direct inspection of the
// shipped .glb files proved every away-destination bake (templates 01-08 AND
// all 6 challenge maps — checked 8 of the 14 directly) is Y-inverted at the
// source: each one's raw vertex bounding box hangs overwhelmingly BELOW y=0
// (e.g. template-01: y ∈ [-1913, +206] raw units — the opposite of a hill a
// castle "crowns," which should rise mostly ABOVE a y≈0 ground reference).
// Confirmed via `node -e` bbox dumps directly on the shipped GLBs, not
// guessed. Wherever this inversion enters the external export/convert
// pipeline (outside this repo, not traced further — see the project's own
// "scripts/ is gitignored local-only tooling" convention for why that
// pipeline isn't part of this codebase), the fix here is a targeted runtime
// correction: `normalizeTemplateBake`'s new `flipY` mirrors the bake across
// its own Y axis before recentring. Safe for prop/actor placement
// (TemplatePopulation.tsx asks the ground laid here for the height, never the
// stored population Y) — only X/Z placement matters there, and a pure
// Y-mirror never touches those.
// template-09 (HomeMeadow, HomeMeadowWater.tsx) is NOT flipped: it's a separate,
// already-verified call site, and its own bbox is near-flat (~±1 raw unit)
// where a flip would be visually meaningless anyway — left alone rather
// than risk its already-tuned 'origin' groundAnchor logic for zero benefit.
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { useKtx2ExtendLoader } from '@/game/gltfKtx2';
import { useGameStore } from '@/game/store/gameStore';
import { WORLD_DESTINATION_BY_ID, type WorldDestination } from '@/game/data/worlds';
import { resolveWorldWalkableRects } from '@/game/data/templateWalkableFootprint';
import { arenaState } from '@/game/arena';
import { normalizeTemplateBake } from '@/game/templateBake';
import { destinationGroundY, getBakeOffset, getMountedRegion, homeGroundY, sampleTemplateGroundY } from '@/game/ground';
import DungeonScene from './DungeonScene';
import ArenaScene from './ArenaScene';
import { useVisitedGround } from './useGround';
import { exposeDebug } from '@/lib/debugHooks';
import { disposeObject3D } from '@/lib/disposeObject3D';

/** a destination's bake on its ground disc: together, and with nothing else, the ground there */
function Bake({ dest }: { dest: WorldDestination }) {
  const extendKtx2 = useKtx2ExtendLoader();
  const { scene } = useGLTF(dest.model, true, true, extendKtx2);
  const { group, offset } = useMemo(() => normalizeTemplateBake(scene, dest.worldScale, 'bboxMin', true, dest.id), [scene, dest]);
  const ground = useRef<THREE.Group>(null);
  useVisitedGround(dest.id, ground, offset);
  // CLN-24 · let the bake go when the player leaves. Its cache entry, or a session that visits many destinations keeps
  // every one of them for good; and its GPU resources, for un-referencing is not disposal (lib/disposeObject3D.ts):
  // measured before this, each visit to The King's Approach left about 1.7 MB of vertex buffers pinned inside the
  // renderer. The mounted group is a clone that shares geometry, materials and textures with the cached `scene`, so
  // disposing through `scene` covers both — and a `<primitive>` is never disposed by react-three-fiber itself.
  useEffect(() => () => {
    disposeObject3D(scene);
    useGLTF.clear(dest.model);
  }, [scene, dest.model]);
  return (
    <group ref={ground}>
      <GroundDisc dest={dest} offset={offset} />
      <primitive object={group} />
    </group>
  );
}

const DISC_SIDES = 24;
/** The disc a bake's real geometry sits on: the floor past the edge of an irregular bake. Wide enough to lie under every
 *  corner of where the player can walk; where nothing says where that is (the challenge grounds), under the circle that
 *  bounds him there. */
function GroundDisc({ dest, offset }: { dest: WorldDestination; offset: THREE.Vector3 }) {
  const reach = useMemo(() => {
    const rects = resolveWorldWalkableRects(dest, offset);
    if (!rects) return dest.radius;
    return Math.max(...rects.flatMap((r) => [r.minX, r.maxX].flatMap((x) => [r.minZ, r.maxZ].map((z) => Math.hypot(x - dest.origin.x, z - dest.origin.z)))));
  }, [dest, offset]);
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      {/* drawn with straight sides, whose middles lie nearer than its corners */}
      <circleGeometry args={[(reach + 4) / Math.cos(Math.PI / DISC_SIDES), DISC_SIDES]} />
      <meshStandardMaterial color="#4c7a3a" roughness={1} />
    </mesh>
  );
}

// planted at a claimed plot's exact position (Phase 13) — a plain
// procedural pole + pennant, the same "no dedicated model, keep it simple"
// treatment as the fishing dock's shore sign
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
  // a generated interior, not a real bake — its own dim torch-lit mood
  // instead of the outdoor fill light every real diorama needs, and no
  // claimable-plot flag (see Phase 13) since it regenerates every entry
  if (dest.id === 'dungeon') return <group position={at}><DungeonScene /></group>;
  // requested 2026-08-03: same non-baked treatment as the Crypt above —
  // ArenaScene supplies its own lighting/fog per the active environment
  // (game/arena.ts), reskinned rather than regenerated
  if (dest.id === 'arena') return <group position={at}><ArenaScene envId={arenaState.env} /></group>;
  return (
    <group position={at}>
      {/* the home world's sun is a fixed direction tuned for its own terrain;
          out here, with arbitrary hill orientations and no matching shadow
          camera coverage, that leaves slopes facing away from it essentially
          unlit — a generous fill light keeps the bake readable from every
          angle regardless of which way its terrain happens to face */}
      <hemisphereLight args={['#dfe8ff', '#3d6b2f', 4]} />
      <ambientLight intensity={3} />
      <Bake key={dest.id} dest={dest} />
      {claim && <ClaimFlag x={claim.x - dest.origin.x} z={claim.z - dest.origin.z} groundY={claim.groundY} />}
    </group>
  );
}

// debug/test access only: a live check asks the ground itself how high it is
exposeDebug('__kkworld', {
  sampleTemplateGroundY, destinationGroundY, getMountedRegion, getBakeOffset, homeGroundY,
});

export default function TemplateWorld() {
  const destination = useGameStore((s) => s.destination);
  const dest = destination ? WORLD_DESTINATION_BY_ID[destination] : null;
  return dest ? <TemplateWorldRoot dest={dest} /> : null;
}
