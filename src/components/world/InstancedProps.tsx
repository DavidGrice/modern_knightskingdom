'use client';
// Instanced rendering for repeated props (forest trees, rocks, herb patches, fences, a crypt's walls):
// PropModel.tsx's per-node useModel+clone(true)+traverse path is fine for a
// one-off prop, but a few dozen trees each paying that cost (plus a separate
// draw call per sub-mesh) adds up. Here the same normalize-upright-and-ground
// step runs once per (url, height) pair, each sub-mesh's local
// transform is baked into its own geometry, and every node becomes one row in
// that sub-mesh's InstancedMesh — same visual result as PropModel, one draw
// call per sub-mesh instead of one per node.
//
// The rows are written when the nodes change and at no other time (placeInstances). They were drei's <Instances> until
// 2026-12: a scene object for every part of every node, each worked out again and uploaded again on every frame — half
// of all the objects in a new game, for things that never move.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { isFlame } from '@/lib/flames';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import type { PieceHeight } from '@/lib/scale';
import { useFrame } from '@react-three/fiber';
import { worldEnv } from '@/game/env';
import { useModel } from '@/game/models';

/** O6's self-illumination baseline — see its own comment below for why it
 *  exists at all. */
const SELF_LIT_INTENSITY = 0.18;

export interface SubMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/**
 * CLN-24 · release a sub-mesh list's geometries and materials when the list is replaced or its owner unmounts.
 *
 * They reach the batch as ready-made objects, and react-three-fiber only disposes what it created from JSX — so before
 * this, every remount pinned another set of vertex buffers for good (three keeps an undisposed geometry's attributes
 * reachable through its vertex-array cache). A trip away and back re-creates every tree, herb, fence and rock group at
 * home, and every descent re-creates the crypt's walls.
 *
 * Textures are deliberately left alone: a sub-mesh material is a clone, but its maps still belong to the shared GLTF
 * cache, and `material.dispose()` does not touch them. Both objects stay usable after dispose() — three uploads them
 * again if they are drawn — so React re-running this effect without a rebuild is harmless.
 */
export function useDisposeSubMeshes(subMeshes: SubMesh[]): void {
  useEffect(() => () => {
    for (const sm of subMeshes) {
      sm.geometry.dispose();
      sm.material.dispose();
    }
  }, [subMeshes]);
}

function useInstancedSubMeshes(url: string, height: PieceHeight | undefined, selfLit: boolean): SubMesh[] {
  const scene = useModel(url);
  const subMeshes = useMemo(() => {
    const holder = standUpright(modelName(url), scene.clone(true), height); // (as PropModel.tsx does)
    holder.updateMatrixWorld(true);

    const subMeshes: SubMesh[] = [];
    holder.traverse((c) => {
      if (!(c as THREE.Mesh).isMesh) return;
      const mesh = c as THREE.Mesh;
      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(mesh.matrixWorld);
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      // Clone rather than mutate the shared GLTF-cached material: useModel's
      // cache is keyed by url, so the original object can be reused anywhere
      // else this same GLB is loaded (e.g. a decorative PropModel elsewhere).
      // `.clone()` on a mesh does not deep-clone its material, so writing
      // `.side`/`.emissive` on the original silently leaked into every other
      // consumer of the same asset.
      const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const material = source.clone() as THREE.MeshStandardMaterial;
      material.side = THREE.DoubleSide;
      // O6 · small ground-level props (herb patches) read as "gone" at night
      // — ambient drops from 0.75 to 0.28 (env.ts) and there is nothing about
      // a small prop that reads clearly at that light level. A resource that
      // exists on the map must stay visibly findable regardless of the
      // clock, so it self-illuminates a little rather than depending purely
      // on scene lighting — subtle in daylight (its own baked color, at 18%),
      // the difference that actually matters at night.
      if (selfLit && material.emissive) {
        material.emissive.copy(material.color);
        material.emissiveIntensity = SELF_LIT_INTENSITY;
      }
      subMeshes.push({ geometry, material });
    });
    return subMeshes;
  }, [scene, url, height, selfLit]);
  useDisposeSubMeshes(subMeshes);
  return subMeshes;
}

/** The fewest rows a batch reserves: more than a meadow's herbs or a ground's trees come to, so ordinary play — planting
 *  and watering a whole cultivated plot included — hardly ever outgrows a batch. 32 rows are about 2.4 KB. */
const MIN_CAPACITY = 32;

/** The rows a batch of `needed` reserves: a power of two, so that the number changes as rarely as it can (a batch that
 *  outgrows its buffer is made anew, see InstancedSubMeshes). */
export function capacityFor(needed: number): number {
  let cap = MIN_CAPACITY;
  while (cap < needed) cap *= 2;
  return cap;
}

export interface InstancedNode {
  x: number;
  z: number;
  /** the ground's height there, in world y: 0 unless the caller knows better (DungeonScene.tsx's walls stand on the
   *  crypt's flat floor) */
  y?: number;
  yaw: number;
  scale: number;
  /** multiplied against the sub-mesh's own baked material color — used for
   *  the seasonal tree tint (see ResourceNodes.tsx's TreeGroup); omit for no
   *  tint (white multiply, i.e. the model's original baked color) */
  color?: string;
}

const _instanceMatrix = new THREE.Matrix4();
const _instanceTurn = new THREE.Quaternion();
const _instanceAt = new THREE.Vector3();
const _instanceScale = new THREE.Vector3();
const _instanceSphere = new THREE.Sphere();
const _instanceTint = new THREE.Color();
const _UP = new THREE.Vector3(0, 1, 0);

/** where `n` stands, its turn and its scale, as the matrix its row holds (scratch: read it before the next call) */
function instanceMatrixOf(n: InstancedNode): THREE.Matrix4 {
  _instanceTurn.setFromAxisAngle(_UP, n.yaw);
  return _instanceMatrix.compose(_instanceAt.set(n.x, n.y ?? 0, n.z), _instanceTurn, _instanceScale.setScalar(n.scale));
}

/** F-21 · the sphere that holds every instance of `geometry` placed as `nodes` (where each stands, its turn and its
 *  scale), in the batch's own frame — what three culls an instanced batch against. three works that sphere out for
 *  itself only once, the first time it culls the batch, from wherever its instances stood then, and never again, so a
 *  batch whose instances come to stand somewhere else is culled against where they were. So it was with the rocks
 *  (ResourceNodes.tsx's RockGroup). A batch with no live rock is taken down, and the first boulder back of a quarry mined
 *  out mounted it again: its sphere held that one boulder, and each one back after it was drawn only while that one's
 *  spot was in view — gone as the player looked straight at it to mine it, a part of it there (each part is a batch of
 *  its own) as he turned away. And away from home the batch, holding a destination's rocks, kept home's quarry's
 *  sphere, 3 km off, and drew them nowhere. The flowers' fault of 2026-08-04 (#134), put right there by turning their
 *  culling off. */
export function instancesSphere(geometry: THREE.BufferGeometry, nodes: readonly InstancedNode[], out = new THREE.Sphere()): THREE.Sphere {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  out.makeEmpty();
  for (const n of nodes) out.union(_instanceSphere.copy(geometry.boundingSphere!).applyMatrix4(instanceMatrixOf(n)));
  return out;
}

/** Write `nodes` into `mesh`, a row each: where it stands, and its tint. The batch then draws exactly these and is
 *  culled by the sphere that holds them. `mesh` must have been made with room for them.
 *
 *  Every batch carries tints, white where a node has none: the graphics card needs one program for a batch with tints
 *  and another for one without, and each more to make is a stop of tens of milliseconds as the world comes up. */
export function placeInstances(mesh: THREE.InstancedMesh, nodes: readonly InstancedNode[]): void {
  nodes.forEach((n, i) => {
    mesh.setMatrixAt(i, instanceMatrixOf(n));
    mesh.setColorAt(i, _instanceTint.set(n.color ?? '#ffffff'));
  });
  mesh.count = nodes.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.boundingSphere = instancesSphere(mesh.geometry, nodes, mesh.boundingSphere ?? undefined);
}

const noRaycast = () => null;

/** One sub-mesh of a batch: an InstancedMesh with room for `capacity` rows, written when its nodes change. */
function InstancedPart({ part, nodes, capacity, frustumCulled }: { part: SubMesh; nodes: InstancedNode[]; capacity: number; frustumCulled: boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  // before the frame that first draws them: a layout effect, not an effect
  useLayoutEffect(() => { if (mesh.current) placeInstances(mesh.current, nodes); }, [nodes]);
  return (
    <instancedMesh
      ref={mesh}
      args={[part.geometry, part.material, capacity]}
      // nothing asks a batch what it hit, and three would test every row of it
      raycast={noRaycast}
      castShadow={!isFlame(part.material)}
      receiveShadow
      frustumCulled={frustumCulled}
    />
  );
}

/** Renders `nodes` as instances of an already-computed `subMeshes` list —
 *  the shared plumbing behind InstancedProp (GLB-sourced sub-meshes) and any
 *  procedurally-built prop that wants the same instancing treatment (see
 *  ResourceNodes.tsx's rock groups: dodecahedron primitives baked into
 *  SubMesh geometries the same way a GLB's are, then handed here).
 *
 *  `nodes` should keep its identity while nothing in it changes (memoise it): a new array is written out again.
 *
 *  `frustumCulled` has no default here because the right answer depends on how the nodes are spread. A batch is one
 *  draw with one culling sphere round all of its instances (instancesSphere), so culling is right, and worth having,
 *  for a batch that is often out of sight as a whole: a quarry's rocks, a crypt's walls. Turn it off only for a small,
 *  compact patch (trees, herbs), where there is nothing to save. */
export function InstancedSubMeshes({ subMeshes, nodes, frustumCulled }: { subMeshes: SubMesh[]; nodes: InstancedNode[]; frustumCulled: boolean }) {
  // An instanced buffer cannot grow, so a batch that outgrows it is made anew (the capacity is in its key). It never
  // shrinks either: a batch that did, each time a herb was picked, had fewer rows in its buffer than it was asked to
  // draw when the herb came back, which Chrome lets pass and Firefox answers by drawing nothing (2026-07-28).
  const capacity = useRef(0);
  if (nodes.length > capacity.current) capacity.current = capacityFor(nodes.length);
  if (nodes.length === 0) return null;
  return (
    <>
      {subMeshes.map((part) => (
        <InstancedPart
          key={`${part.geometry.uuid}:${capacity.current}`}
          part={part}
          nodes={nodes}
          capacity={capacity.current}
          frustumCulled={frustumCulled}
        />
      ))}
    </>
  );
}

/** Renders every `node` as an instance of the same normalized GLB prop —
 *  drop-in replacement for mapping many <PropModel url={url} .../> when the
 *  nodes share one url and only their transform (and a per-node scale, e.g.
 *  a tree shrinking as it's chopped) differ. */
export function InstancedProp({
  url, height, nodes, selfLit = false, frustumCulled = true,
}: {
  url: string;
  /** how tall a piece of the catalogue stands (metres); nothing else says so for itself (lib/scale.ts) */
  height?: PieceHeight;
  nodes: InstancedNode[];
  /** O6 · give the instances a low, always-on emissive so they stay visibly
   *  findable at night instead of depending entirely on scene lighting. */
  selfLit?: boolean;
  /** see InstancedSubMeshes: off only for a small, compact patch */
  frustumCulled?: boolean;
}) {
  const subMeshes = useInstancedSubMeshes(url, height, selfLit);
  // Reported 2026-07-30: self-lit props (herb patches) stayed at full
  // brightness through dark, rainy weather — the fixed intensity above was
  // tuned to be subtle against FULL daylight ambient, but never dims back
  // down when rain knocks that ambient down too (DayNight.tsx's own
  // `rainDim` only ever touches light sources, never this emissive term).
  // Scaled by the same rainDim formula here so it fades with the weather
  // instead of sitting on top of it — night alone is untouched, since
  // staying findable after dark is the one thing this was built for.
  useFrame(() => {
    if (!selfLit) return;
    const rainDim = 1 - worldEnv.rain * 0.45;
    for (const sm of subMeshes) {
      const mat = sm.material as THREE.MeshStandardMaterial;
      if (mat.emissive) mat.emissiveIntensity = SELF_LIT_INTENSITY * rainDim;
    }
  });
  return <InstancedSubMeshes subMeshes={subMeshes} nodes={nodes} frustumCulled={frustumCulled} />;
}
