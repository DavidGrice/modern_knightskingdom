'use client';
// A model of the original's, drawn on its own: stood upright on the ground, and as large as it is beside a minifigure
// (lib/scale.ts). A piece of the catalogue is drawn by Piece.tsx.
import { useMemo } from 'react';
import * as THREE from 'three';
import { fold } from '@/lib/fold';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { useModel } from '@/game/models';

/** the models that have been stood up so far, by their address */
const standing = new Map<string, THREE.Group>();

/** The model at `url`, stood upright and life size. Whoever asks for the same is given the same: draw a copy of it. */
export function useProp(url: string): THREE.Group {
  const model = useModel(url);
  let prop = standing.get(url);
  if (!prop) standing.set(url, prop = fold(new THREE.Group().add(standUpright(modelName(url), model.clone(true)))));
  return prop;
}

/** (Its name in the scene is its address.) */
export default function PropModel({ url, position = [0, 0, 0], yaw = 0, scale = 1 }: {
  url: string;
  position?: [number, number, number];
  yaw?: number;
  scale?: number;
}) {
  const model = useProp(url);
  const instance = useMemo(() => model.clone(true), [model]);
  return <primitive object={instance} name={url} position={position} rotation-y={yaw} scale={scale} />;
}
