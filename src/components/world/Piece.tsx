'use client';
// A piece of the catalogue as it is drawn, whoever draws it: one that stands, one that goes up on its site
// (ConstructionSite.tsx), one that is about to be set down (components/build/Ghosts.tsx). It is put together of its models
// once (game/pieces.ts), and what is drawn are copies of that.
import { useMemo } from 'react';
import * as THREE from 'three';
import { shellOf } from '@/lib/fold';
import { castAndCatchShadows } from '@/lib/shadows';
import { BUILDABLE_BY_ID } from '@/game/data/buildables';
import type { Size } from '@/game/data/modelSizes';
import { useModels } from '@/game/models';
import { modelsOf, putTogether } from '@/game/pieces';

/** the pieces that have been put together so far, and their shells, by their types */
const standing = new Map<string, THREE.Group>(), shells = new Map<string, THREE.BufferGeometry>();

/** The piece `type`, on the ground and over the origin, at a turn of 0. Whoever asks for the same is given the same: draw a
 *  copy of it. (Of one that the game makes itself, of boxes (Handmade.tsx), it is a block as large as that.) */
export function usePiece(type: string): THREE.Group {
  const { made, size } = BUILDABLE_BY_ID[type];
  let piece = standing.get(type);
  const models = useModels(made && !piece ? modelsOf(made) : []); // (a hook: whatever the piece, it is asked)
  if (!piece) standing.set(type, piece = made ? putTogether(made, models) : new THREE.Group().add(blockOf(size)));
  return piece;
}

function blockOf([w, h, d]: Size): THREE.Mesh {
  const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ color: '#c9c2b0' }));
  castAndCatchShadows(block);
  return block;
}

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
