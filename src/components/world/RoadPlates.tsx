'use client';
// The original's road plates, laid in the grass: a road printed on a square of dark green. Of that square nothing is drawn, so that the
// real grass is seen there, with its light, its shadows and its season, and nobody sees where a plate ends. The road thins out into the
// grass along its edge, as the trails of the country do (realm/mesh.ts).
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

/** over how much of a plate the road thins out (1 is as wide as that is), and how far from a plate's rim its picture is not asked any more:
 *  all along that runs a line */
const FADES = 0.04, RIM = 0.012;
/** before whatever else one sees through, the trails that lead over it above all */
const PASS = -0.4;

/** Leaves out of what `material` draws all that is green, and has what is left thin out toward it: how much there is of the road at a
 *  spot goes by how many of the spots round it are of the road. */
export function withoutGrass(material: THREE.Material, part?: { renderOrder?: number }): void {
  Object.assign(material, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (part) part.renderOrder = PASS;
  material.customProgramCacheKey = cacheKey;
  material.onBeforeCompile = (shader) => {
    // (its walls are let down into the ground, and would be seen between two plates as a dark line)
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3( position.x, ${THICK.toFixed(4)}, position.z );`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
#ifdef USE_MAP
	float road = 0.0, sandy = 0.0;
	vec3 sand = vec3( 0.0 );
	for ( int i = 0; i < 17; i ++ ) { // (one in the middle, and two rings of them round it)
		float k = float( i ), far = i == 0 ? 0.0 : i < 7 ? 0.5 : 1.0, way = k * 1.0472 * ( i < 7 ? 1.0 : 0.6 );
		vec3 at = texture2D( map, clamp( vMapUv + ${FADES} * far * vec2( cos( way ), sin( way ) ), ${RIM}, ${1 - RIM} ) ).rgb;
		road += step( at.g, max( max( at.r, at.b ), 0.003 ) * ${GREENER} );
		if ( at.r > at.g ) { sand += at; sandy += 1.0; }
	}
	if ( sandy < 0.5 ) discard;
	vec3 printed = texture2D( map, vMapUv ).rgb;
	float tone = dot( diffuseColor.rgb, vec3( 1.0 ) ) / max( dot( printed, vec3( 1.0 ) ), 0.01 );
	printed = texture2D( map, clamp( vMapUv, ${RIM}, ${1 - RIM} ) ).rgb;
	diffuseColor.rgb = tone * mix( sand / sandy, printed, smoothstep( 0.9, 1.0, sandy / 17.0 ) ); // (at the edge the picture has a light green line)
	diffuseColor.a = smoothstep( 0.2, 0.95, road / 17.0 );
#else
	if ( diffuseColor.g > max( max( diffuseColor.r, diffuseColor.b ), 0.003 ) * ${GREENER} ) discard;
#endif`);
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
