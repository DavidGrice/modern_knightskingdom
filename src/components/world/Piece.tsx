'use client';
// A piece of the catalogue as it is drawn, whoever draws it: one that stands, one that goes up on its site
// (ConstructionSite.tsx), one that is about to be set down (components/build/Ghosts.tsx). It is put together of its models
// once (game/pieces.ts), and what is drawn are copies of that. So is whatever else is laid of the original's bricks.
import { useMemo } from 'react';
import * as THREE from 'three';
import { shellOf } from '@/lib/fold';
import { memoEach } from '@/lib/memo';
import { meshesOf } from '@/lib/meshesOf';
import { castAndCatchShadows } from '@/lib/shadows';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import type { Build } from '@/game/data/builds';
import { useModels } from '@/game/models';
import { modelsOf, putTogether } from '@/game/pieces';

/** the builds that have been put together so far, and the shells of the pieces, by their types */
const standing = new Map<Build, THREE.Group>(), shells = new Map<string, THREE.BufferGeometry>();

/** The build on the ground and over the origin, at a turn of 0. Whoever asks for the same is given the same: draw a copy of
 *  it. */
function useBuild(build: Build | undefined): THREE.Group | undefined {
  let group = build && standing.get(build);
  const models = useModels(build && !group ? modelsOf(build) : []); // (a hook: whatever is there, it is asked)
  if (build && !group) standing.set(build, group = putTogether(build, models));
  return group;
}

/** what is there for a piece that is no build yet, Richard's jail (JailModel.tsx) or a castle's foundation: a block as large as
 *  that */
const blockFor = memoEach((type: string): THREE.Group => {
  const [w, h, d] = BUILDABLE_BY_ID[type].size;
  const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ color: '#c9c2b0' }));
  castAndCatchShadows(block);
  return new THREE.Group().add(block);
});
/** The piece `type`, as a build is given. */
export const usePiece = (type: string): THREE.Group => useBuild(BUILDABLE_BY_ID[type].made) ?? blockFor(type);

/** ...and as one shape in its own colours (lib/fold.ts), which is shared as well */
export function useShell(type: string): THREE.BufferGeometry {
  const piece = usePiece(type);
  let shell = shells.get(type);
  if (!shell) shells.set(type, shell = shellOf(piece));
  return shell;
}

/** One as it stands. (Its name is its type, for whoever looks for it in the scene.) */
export default function Piece({ type, position = [0, 0, 0], yaw = 0, scale = 1 }: {
  type: string;
  position?: [number, number, number];
  yaw?: number;
  scale?: number;
}) {
  const piece = usePiece(type);
  const instance = useMemo(() => piece.clone(true), [piece]);
  return <primitive object={instance} name={type} position={position} rotation-y={yaw} scale={scale} />;
}

/** What is laid of bricks and is no piece of the catalogue: given as a piece is, */
export const useLaid = (build: Build): THREE.Group => useBuild(build)!;
/** ...and as it stands. `mesh`: how its meshes are drawn, where that is not as those of a piece are. */
export function Laid({ build, mesh }: { build: Build; mesh?: Partial<Pick<THREE.Mesh, 'castShadow' | 'onBeforeRender' | 'onAfterRender'>> }) {
  const laid = useLaid(build), instance = useMemo(() => {
    const own = laid.clone(true);
    if (mesh) for (const one of meshesOf(own)) Object.assign(one, mesh);
    return own;
  }, [laid, mesh]);
  return <primitive object={instance} />;
}
