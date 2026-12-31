'use client';
// A model of the original's, drawn on its own: stood upright on the ground, and as large as it is beside a minifigure
// (lib/scale.ts). A piece of the catalogue is drawn by Piece.tsx.
import { useMemo } from 'react';
import * as THREE from 'three';
import { fold } from '@/lib/fold';
import { bullOn, inLivery, type Livery } from '@/lib/livery';
import { modelName } from '@/lib/modelName';
import { standUpright } from '@/lib/obj/standUpright';
import { useModels } from '@/game/models';
import { MODELS } from '@/game/data/dressing';

/** the models that have been stood up so far, by their address, and by whose colors they are in */
const standing = new Map<string, THREE.Group>();
/** what flies the bull's flag among the original's models (lib/livery.ts) */
const FLIES_THE_BULL = MODELS.ram.model;

/** The model at `url`, stood upright and life size, in the colors it has or in somebody's `livery`. Whoever asks for the same is given the
 *  same: draw a copy of it. */
export function useProp(url: string, livery?: Livery): THREE.Group {
  const [model, flies] = useModels(livery ? [url, FLIES_THE_BULL] : [url]), name = livery ? `${url} ${livery}` : url;
  let prop = standing.get(name);
  if (!prop) {
    prop = fold(new THREE.Group().add(standUpright(modelName(url), model.clone(true))));
    standing.set(name, livery ? inLivery(prop, bullOn(flies)) : prop);
  }
  return standing.get(name)!;
}

/** (Its name in the scene is its address.) */
export default function PropModel({ url, position = [0, 0, 0], yaw = 0, scale = 1, livery }: {
  url: string;
  position?: [number, number, number];
  yaw?: number;
  scale?: number;
  livery?: Livery;
}) {
  const model = useProp(url, livery);
  const instance = useMemo(() => model.clone(true), [model]);
  return <primitive object={instance} name={url} position={position} rotation-y={yaw} scale={scale} />;
}
