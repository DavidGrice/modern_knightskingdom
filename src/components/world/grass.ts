'use client';
// The grass of the homestead: of its field, which has the original's own picture of grass on it, and of the hills the game
// has raised there. One material is worn by all of it, so that a hill is as green as the field at its foot, goes over with
// it from season to season, and nobody can see where the one ends and the other begins.
//
// There is a hole in it wherever a waterway has been dug (game/waterworks.ts). The field is one large mesh, which a pit
// under it cannot be seen through, and to draw the water over it would draw it through walls too: so what lies within a
// waterway is not drawn at all, and throws no shadow into the pit either.
import * as THREE from 'three';
import { seasonOf, worldEnv } from '@/game/env';
import { MAX_WATERWORKS } from '@/game/waterworks';
import type { WaterFeature } from '@/game/types';

/** the grass in the original's picture, all in all */
const GREEN = '#36992d';

/** What each season makes of it: the colour it goes over to, spring first, and how much of the way. (Never all of it: the
 *  hills painted on the sky are green the whole year.) */
const SEASONS = ([[GREEN, 0], ['#6fa832', 0.5], ['#a88a35', 0.6], ['#dfe6e2', 0.5]] as const).map(([colour, share]) => {
  const { r, g, b } = new THREE.Color(colour);
  return new THREE.Vector4(r, g, b, share);
});

const season = { value: SEASONS[0].clone() };
/** within which the ground has been dug away: least and greatest x, least and greatest z */
const dug = { value: Array.from({ length: MAX_WATERWORKS }, () => new THREE.Vector4()) };
const dugCount = { value: 0 };

type Shader = Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'vertexShader' | 'fragmentShader'>;

/** leaves out of what `shader` draws all that has been dug away */
function dig(shader: Shader): void {
  Object.assign(shader.uniforms, { dug, dugCount });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vAcross;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAcross = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vAcross;\nuniform vec4 dug[ ${MAX_WATERWORKS} ];\nuniform int dugCount;`)
    .replace('void main() {', /* glsl */`void main() {
	for ( int i = 0; i < ${MAX_WATERWORKS}; i ++ ) {
		if ( i >= dugCount ) break;
		if ( vAcross.x > dug[ i ].x && vAcross.x < dug[ i ].y && vAcross.y > dug[ i ].z && vAcross.y < dug[ i ].w ) discard;
	}`);
}

/** The colour of the season, with the light and the dark there is in the picture. */
class GrassMaterial extends THREE.MeshLambertMaterial {
  override onBeforeCompile(shader: Shader): void {
    dig(shader);
    shader.uniforms.season = season;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 season;')
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
	diffuseColor.rgb = mix( diffuseColor.rgb, season.rgb * luminance( diffuseColor.rgb ) / ${luminance(new THREE.Color(GREEN)).toFixed(4)}, season.a );`);
  }
}

const luminance = ({ r, g, b }: THREE.Color): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

class GrassShadow extends THREE.MeshDepthMaterial {
  override onBeforeCompile(shader: Shader): void { dig(shader); }
}

/** (seen from below too: the field's triangles face either way) */
export const GRASS: THREE.MeshLambertMaterial = new GrassMaterial({ color: GREEN, side: THREE.DoubleSide });
/** for the `customDepthMaterial` of whatever wears GRASS and may have waterways dug in it */
export const GRASS_SHADOW: THREE.MeshDepthMaterial = new GrassShadow({ depthPacking: THREE.RGBADepthPacking });

/** has the grass look as in `picture`, which until then is of one plain green */
export function paintGrass(picture: THREE.Texture | null): void {
  if (!picture || GRASS.map === picture) return;
  GRASS.map = picture;
  GRASS.color.set('white');
  GRASS.needsUpdate = true;
}

/** the waterways there are now */
export function digGrass(waterways: readonly Pick<WaterFeature, 'x' | 'z' | 'halfX' | 'halfZ'>[]): void {
  dugCount.value = Math.min(waterways.length, MAX_WATERWORKS);
  waterways.slice(0, MAX_WATERWORKS).forEach(({ x, z, halfX, halfZ }, i) => dug.value[i].set(x - halfX, x + halfX, z - halfZ, z + halfZ));
}

/** `dt` seconds on: a new season comes over the grass in half a minute, and has come if there is all the time in the world */
export function growGrass(dt: number): void {
  season.value.lerp(SEASONS[seasonOf(worldEnv.dayCount)], Math.min(1, dt * 0.15));
}
