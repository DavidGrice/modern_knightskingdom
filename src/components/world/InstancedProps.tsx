'use client';
// Instanced rendering for repeated props (forest trees, rocks, herb patches) and pieces of the catalogue (all that the player
// has placed, Buildings.tsx; a castle's on its sockets, SiteAssembly.tsx; fences, a crypt's walls): a copy for each node is
// fine for a one-off prop, but a few dozen trees each paying that cost (plus a separate draw call per sub-mesh) adds up. Here
// every node becomes one row in each sub-mesh's InstancedMesh: same visual result, one draw call per sub-mesh instead of one
// per node.
//
// The rows are written when the nodes change and at no other time (placeInstances). They were drei's <Instances> until
// 2026-12: a scene object for every part of every node, each worked out again and uploaded again on every frame — half
// of all the objects in a new game, for things that never move.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { memoEach } from '@/lib/memo';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { castsShadow } from '@/lib/shadows';
import { useFrame } from '@react-three/fiber';
import { worldEnv } from '@/game/env';
import type { Build } from '@/game/data/builds';
import { useModel } from '@/game/models';
import { useLaid, usePiece } from './Piece';

/** O6's self-illumination baseline — see its own comment below for why it
 *  exists at all. */
const SELF_LIT_INTENSITY = 0.18;

export interface SubMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** how it lies in its model, unless its geometry has that worked in */
  lies?: THREE.Matrix4;
  /** what its shadow is drawn with, if that is of a kind of its own: that of a cloth waves as well (lib/cloth.ts) */
  shadow?: THREE.Material;
  /** when it is drawn, among what can be seen through: the higher the later (0 if nothing is said) */
  renderOrder?: number;
}

/**
 * CLN-24 · release a sub-mesh list's geometries and materials when the list is replaced or its owner unmounts.
 *
 * They reach the batch as ready-made objects, and react-three-fiber only disposes what it created from JSX — so before
 * this, every remount pinned another set of vertex buffers for good (three keeps an undisposed geometry's attributes
 * reachable through its vertex-array cache). A trip away and back re-creates every group of trees and herbs at home.
 * (What is laid of bricks has no need of it: what an InstancedPiece or an InstancedLaid draws is there once, and stays.)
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

/** The meshes of `model`, each lying as it does in that, with geometries and materials that are nobody else's: a change to
 *  one the model wears would show wherever else that is drawn. */
function subMeshesOf(model: THREE.Object3D): SubMesh[] {
  model.updateMatrixWorld(true);
  return meshesOf(model).map((mesh) => ({
    geometry: mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), material: materialsOf(mesh)[0].clone(),
  }));
}

/** O6 · small ground-level props (herb patches) read as "gone" at night: there is nothing about a small prop that reads
 *  clearly at that light level. A resource that exists on the map must stay visibly findable regardless of the clock, so it
 *  self-illuminates a little rather than depending purely on scene lighting — subtle in daylight (its own colour, at 18%),
 *  the difference that actually matters at night. */
function lightUp({ material }: SubMesh): void {
  const { color, emissive } = material as THREE.MeshStandardMaterial;
  if (!emissive) return;
  emissive.copy(color);
  (material as THREE.MeshStandardMaterial).emissiveIntensity = SELF_LIT_INTENSITY;
}

/** takes a loose brick's own colour off it, for each copy to have one of its own (as lib/paint.ts gives a single one) */
function bare({ material }: SubMesh): void {
  (material as THREE.MeshStandardMaterial).color.set('white');
  material.vertexColors = false;
}

/** what all of a thing is made of, in place of what its file says, and when that is drawn (as of SubMesh) */
export type Look = Required<Pick<SubMesh, 'material' | 'renderOrder'>>;

function useInstancedSubMeshes(url: string, selfLit: boolean, painted: boolean, look?: Look, change?: (material: THREE.Material, part: SubMesh) => void): SubMesh[] {
  const scene = useModel(url);
  const subMeshes = useMemo(() => {
    const parts = subMeshesOf(standUpright(modelName(url), scene.clone(true))); // (as PropModel.tsx does)
    if (selfLit) parts.forEach(lightUp);
    if (painted) parts.forEach(bare);
    if (change) parts.forEach((part) => change(part.material, part));
    return look ? parts.map((part) => ({ ...part, ...look })) : parts;
  }, [scene, url, selfLit, painted, look, change]);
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
  /** how far it is tipped over to its side before it is turned (radians): a quarter for what stands on its edge, as a wheel
   *  does. (Its foot, where it stands, is then at its side.) */
  tip?: number;
  scale: number;
  /** multiplied against the sub-mesh's own baked material color — used for
   *  the seasonal tree tint (see ResourceNodes.tsx's TreeGroup); omit for no
   *  tint (white multiply, i.e. the model's original baked color) */
  color?: string;
}

const _instanceMatrix = new THREE.Matrix4();
const _instanceTurn = new THREE.Quaternion();
const _instanceTip = new THREE.Quaternion();
const _instanceAt = new THREE.Vector3();
const _instanceScale = new THREE.Vector3();
const _instanceSphere = new THREE.Sphere();
const _instanceTint = new THREE.Color();
const _UP = new THREE.Vector3(0, 1, 0);
const _AHEAD = new THREE.Vector3(0, 0, 1);

/** where `n` stands, its turn and its scale, as the matrix its row holds, for a part that `lies` so in the model (scratch:
 *  read it before the next call) */
function instanceMatrixOf(n: InstancedNode, lies?: THREE.Matrix4): THREE.Matrix4 {
  _instanceTurn.setFromAxisAngle(_UP, n.yaw);
  if (n.tip) _instanceTurn.multiply(_instanceTip.setFromAxisAngle(_AHEAD, n.tip));
  _instanceMatrix.compose(_instanceAt.set(n.x, n.y ?? 0, n.z), _instanceTurn, _instanceScale.setScalar(n.scale));
  return lies ? _instanceMatrix.multiply(lies) : _instanceMatrix;
}

/** F-21 · the sphere that holds every instance of `geometry` placed as `nodes` (where each stands, its turn and its
 *  scale), in the batch's own frame — what three culls an instanced batch against. three works that sphere out for
 *  itself only once, the first time it culls the batch, from wherever its instances stood then, and never again, so a
 *  batch whose instances come to stand somewhere else is culled against where they were. So it was with the rocks
 *  (ResourceNodes.tsx). A batch with no live rock is taken down, and the first boulder back of a quarry mined
 *  out mounted it again: its sphere held that one boulder, and each one back after it was drawn only while that one's
 *  spot was in view — gone as the player looked straight at it to mine it, a part of it there (each part is a batch of
 *  its own) as he turned away. And away from home the batch, holding a destination's rocks, kept home's quarry's
 *  sphere, 3 km off, and drew them nowhere. The flowers' fault of 2026-08-04 (#134), put right there by turning their
 *  culling off. */
export function instancesSphere(geometry: THREE.BufferGeometry, nodes: readonly InstancedNode[], out = new THREE.Sphere(), lies?: THREE.Matrix4): THREE.Sphere {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  out.makeEmpty();
  for (const n of nodes) out.union(_instanceSphere.copy(geometry.boundingSphere!).applyMatrix4(instanceMatrixOf(n, lies)));
  return out;
}

/** Write `nodes` into `mesh`, a row each: where it stands, and its tint. The batch then draws exactly these and is
 *  culled by the sphere that holds them. `mesh` must have been made with room for them, and is of a part that `lies` so in
 *  its model.
 *
 *  Every batch carries tints, white where a node has none: the graphics card needs one program for a batch with tints
 *  and another for one without, and each more to make is a stop of tens of milliseconds as the world comes up. */
export function placeInstances(mesh: THREE.InstancedMesh, nodes: readonly InstancedNode[], lies?: THREE.Matrix4): void {
  nodes.forEach((n, i) => {
    mesh.setMatrixAt(i, instanceMatrixOf(n, lies));
    mesh.setColorAt(i, _instanceTint.set(n.color ?? '#ffffff'));
  });
  mesh.count = nodes.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.boundingSphere = instancesSphere(mesh.geometry, nodes, mesh.boundingSphere ?? undefined, lies);
}

const noRaycast = () => null;

interface Batch {
  /** where each is: keep its identity while nothing in it changes (memoise it), for a new array is written out again */
  nodes: readonly InstancedNode[];
  /** see InstancedSubMeshes: off only for a small, compact patch */
  frustumCulled: boolean;
  /** whether it casts shadows and has them cast on it, as what stands in the world does */
  shadows?: boolean;
  /** false for what only has them cast on it: a room, that would keep the light of its own lamp out */
  casts?: boolean;
  /** whether the mouse finds what is in it (which of its nodes: `instanceId`). three asks each of them in turn, so nobody
   *  does who has no use for the answer. */
  hit?: boolean;
}

/** One sub-mesh of a batch: an InstancedMesh with room for `capacity` rows, written when its nodes change. */
function InstancedPart({ part, nodes, capacity, frustumCulled, shadows = true, casts = shadows, hit = false }: Batch & { part: SubMesh; capacity: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  // before the frame that first draws them: a layout effect, not an effect
  useLayoutEffect(() => { if (mesh.current) placeInstances(mesh.current, nodes, part.lies); }, [nodes]);
  return (
    <instancedMesh
      ref={mesh}
      args={[part.geometry, part.material, capacity]}
      raycast={hit ? THREE.InstancedMesh.prototype.raycast : noRaycast}
      customDepthMaterial={part.shadow}
      castShadow={casts && castsShadow(part.material)}
      receiveShadow={shadows}
      renderOrder={part.renderOrder ?? 0}
      frustumCulled={frustumCulled}
    />
  );
}

/** Renders `nodes` as instances of an already-computed `subMeshes` list —
 *  the shared plumbing behind InstancedProp (GLB-sourced sub-meshes), what
 *  is laid of bricks (Rows), and the ghosts of the build view.
 *
 *  `frustumCulled` has no default here because the right answer depends on how the nodes are spread. A batch is one
 *  draw with one culling sphere round all of its instances (instancesSphere), so culling is right, and worth having,
 *  for a batch that is often out of sight as a whole: a quarry's rocks, a crypt's walls. Turn it off only for a small,
 *  compact patch (trees, herbs), where there is nothing to save. */
export function InstancedSubMeshes({ subMeshes, nodes, ...as }: Batch & { subMeshes: readonly SubMesh[] }) {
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
          key={`${part.geometry.uuid}:${part.material.uuid}:${capacity.current}`}
          part={part}
          nodes={nodes}
          capacity={capacity.current}
          {...as}
        />
      ))}
    </>
  );
}

/** Renders every `node` as an instance of the same prop, life size —
 *  drop-in replacement for mapping many <PropModel url={url} .../> when the
 *  nodes share one url and only their transform (and a per-node scale, e.g.
 *  a tree shrinking as it's chopped) differ. */
export function InstancedProp({ url, nodes, selfLit = false, painted = false, look, change, casts, frustumCulled = true }: Pick<Batch, 'nodes' | 'casts'> & {
  url: string;
  /** each copy is of its node's colour, whatever the file's is: for loose bricks, which are all yellow there */
  painted?: boolean;
  /** made of this, each copy in its node's colour */
  look?: Look;
  /** changes each of its materials, which are nobody else's, or when it is drawn: keep the identity of what does it */
  change?: (material: THREE.Material, part: SubMesh) => void;
  /** O6 · give the instances a low, always-on emissive so they stay visibly
   *  findable at night instead of depending entirely on scene lighting. */
  selfLit?: boolean;
  frustumCulled?: boolean;
}) {
  const subMeshes = useInstancedSubMeshes(url, selfLit, painted, look, change);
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
  return <InstancedSubMeshes subMeshes={subMeshes} nodes={nodes} casts={casts} frustumCulled={frustumCulled} />;
}

/** The same material for what is drawn in rows. three has one program for a mesh and another for a batch, and works out anew
 *  which it needs each time a material goes from the one to the other: to share one would cost more than it saves. */
const forRows = memoEach((material: THREE.Material) => material.clone());

/** The meshes of a piece of the catalogue, which are the same for all that is ever drawn of it: those that are solid, and those
 *  that are seen through, glass and fire. */
const partsOf = memoEach((piece: THREE.Object3D) => {
  piece.updateWorldMatrix(true, true);
  const solid: SubMesh[] = [], clear: SubMesh[] = [];
  for (const mesh of meshesOf(piece)) {
    const { geometry, matrixWorld: lies, customDepthMaterial: shadow } = mesh, [material] = materialsOf(mesh);
    if (material.transparent) clear.push({ geometry, material, lies });
    else solid.push({ geometry, material: forRows(material), lies, shadow: shadow && forRows(shadow) });
  }
  return { solid, clear };
});

/** Every node as one of the same `piece`. What is seen through in that is drawn for each by itself: it has its turn from the back
 *  to the front, among all else that is seen through. (Which of the nodes it is of says its `userData.row`, as `instanceId`
 *  does of what is drawn in rows.) */
function Rows({ piece, nodes, ...as }: Batch & { piece: THREE.Object3D }) {
  const { solid, clear } = partsOf(piece), { shadows = true, hit } = as;
  return (
    <>
      <InstancedSubMeshes subMeshes={solid} nodes={nodes} {...as} />
      {clear.flatMap(({ geometry, material, lies }, part) => nodes.map((node, row) => (
        <mesh
          key={`${part} ${row}`} geometry={geometry} material={material} matrixAutoUpdate={false} matrix={instanceMatrixOf(node, lies).clone()}
          userData={{ row }} raycast={hit ? THREE.Mesh.prototype.raycast : noRaycast} castShadow={shadows && castsShadow(material)} receiveShadow={shadows}
        />
      )))}
    </>
  );
}

/** ...a piece of the catalogue, or something else that is laid of bricks (Piece.tsx) */
export const InstancedPiece = ({ type, ...as }: Batch & { type: string }) => <Rows piece={usePiece(type)} {...as} />;
export const InstancedLaid = ({ build, ...as }: Batch & { build: Build }) => <Rows piece={useLaid(build)} {...as} />;
