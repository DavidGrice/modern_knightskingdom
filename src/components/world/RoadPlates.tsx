'use client';
// The original's road plates, laid in the grass: a road printed on a square of dark green. Of that square nothing is drawn, so that the
// real grass is seen there, with its light, its shadows and its season, right up to the road, and nobody sees where a plate ends.
// (The plates that the player lays are pieces like any other, and may lie on a floor: those are drawn whole, by Piece.tsx.)
import { Suspense, useMemo } from 'react';
import type * as THREE from 'three';
import { plateFor } from '@/game/data/road';
import { urlOf, type ModelFile } from '@/game/data/modelSizes';
import { groupBy } from '@/lib/groupBy';
import { UNIT } from '@/lib/scale';
import { InstancedProp } from './InstancedProps';

/** how high the road lies over the grass, for its plates are let into the ground (metres): enough that the ground is never drawn over it */
export const ROAD_OVER = 0.02;
const THICK = 1.6 * UNIT;

/** how many times as much green a colour has to have in it as of anything else for it to be that of the grass on the plate. (The road is of sand, and
 *  has more red in it than green, and so has whatever lies between the two in the picture.) */
const GREENER = 1.2;
const cacheKey = (): string => 'a road plate';

/** leaves out of what `material` draws all that is green */
export function withoutGrass(material: THREE.Material): void {
  Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.customProgramCacheKey = cacheKey;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
	if ( diffuseColor.g > max( max( diffuseColor.r, diffuseColor.b ), 0.003 ) * ${GREENER} ) discard;`);
  };
}

/** a plate: its middle, and the sides its road leads to (data/road.ts's N, E, So, W) */
export interface RoadPlate { x: number; z: number; mask: number }

/** The plates of a road on level ground, a batch to each kind of them. `scale`: how large they are beside a minifigure. */
export default function RoadPlates({ of, scale = 1 }: { of: readonly RoadPlate[]; scale?: number }) {
  const kinds = useMemo(() => [...groupBy(of.map((plate) => ({ ...plate, ...plateFor(plate.mask) })), ({ id }) => id)].map(([id, plates]) => ({
    url: urlOf(`scenery/${id}` as ModelFile), nodes: plates.map(({ x, z, quarters }) => ({ x, y: ROAD_OVER - THICK * scale, z, yaw: quarters * Math.PI / 2, scale })),
  })), [of, scale]);
  return kinds.map(({ url, nodes }) => <Suspense key={url} fallback={null}><InstancedProp url={url} nodes={nodes} casts={false} change={withoutGrass} /></Suspense>);
}
