// What a weapon may be made of in place of the original's own plastic: its metal, and its grip or shaft. One material of each
// for everybody who has a thing made of it.
import * as THREE from 'three';
import { UNIT } from '../scale';
import { PLASTIC } from '../plastic';
import { GOLD, PolishedMaterial, SILVER } from '../polish';

/** the metals, the plainest first: iron, steel, blued steel, silver, gold, the black iron of Cedric's smiths, and the iron
 *  of a fallen star */
export const METALS = ['iron', 'steel', 'blued', 'silver', 'gold', 'black', 'star'] as const;
export type Metal = (typeof METALS)[number];

/** what the hand closes round: a grip as it comes, or one of leather, ash or oak */
export const GRIPS = ['plain', 'leather', 'ash', 'oak'] as const;
export type Grip = (typeof GRIPS)[number];

const ETCHED = /* glsl */`
	diffuseColor.rgb *= etched( onIt );
	#include <normal_fragment_maps>
`;
const LATTICE = /* glsl */`
varying vec3 onIt;
float chance( vec2 of ) { return fract( sin( dot( of, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
// Iron out of the sky has cooled so slowly that it has grown into a lattice of crystals, laths that lie three ways across
// each other, and an acid brings them out. (Each way is a layer of laths side by side, each lath broken off at places of its
// own. The last layer that has one here is what one sees.)
vec3 etched( vec3 at ) {
	vec2 on = vec2( at.z + 0.35 * at.x, at.y );
	vec3 shows = vec3( 0.62, 0.66, 0.76 );
	for ( int i = 0; i < 3; i ++ ) {
		float turn = 0.4 + 1.0472 * float( i ), wide = 0.62 + 0.16 * float( i );
		vec2 along = vec2( cos( turn ), sin( turn ) );
		float over = dot( on, vec2( - along.y, along.x ) ) / wide, lath = floor( over );
		float piece = floor( dot( on, along ) / 4.5 + 7.0 * chance( vec2( lath, float( i ) ) ) );
		float is = chance( vec2( lath + 31.0 * float( i ), piece ) );
		// its rim is dark, and all of it runs together where it is too far off to be made out
		float far = smoothstep( 0.25, 0.9, fwidth( over ) ), from = abs( fract( over ) - 0.5 );
		float tone = mix( 0.72 + 0.62 * is, 1.0, far ) * mix( 1.0 - 0.45 * smoothstep( 0.34, 0.5, from ), 0.88, far );
		shows = mix( shows, vec3( 0.97, 0.98, 1.06 ) * tone, step( 0.42, is ) * mix( 1.0, 0.7, far ) );
	}
	return shows;
}
void main() {`;

/** Star iron: polished as the great swords are, and etched, so that its crystals show. */
export class StarIronMaterial extends PolishedMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 onIt;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n\tonIt = position * ${(1 / UNIT).toFixed(4)};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', LATTICE)
      .replace('#include <normal_fragment_maps>', ETCHED);
  }
}

const plain = (color: string, roughness: number = PLASTIC.roughness) => (
  new THREE.MeshStandardMaterial({ color, metalness: 0, roughness, side: THREE.DoubleSide })
);

/** the colour of each, as one sees it */
export const METAL_COLOURS: Readonly<Record<Metal, string>> = {
  iron: '#474134', // (the original's own gray for blades and shafts)
  steel: '#a9b0b8', blued: '#6f8fcf', silver: '#d3d9df', gold: '#e0b45a', black: '#0b0b0d', star: '#dfe6f5',
};
export const GRIP_COLOURS: Readonly<Record<Exclude<Grip, 'plain'>, string>> = { leather: '#4a1c12', ash: '#b08d57', oak: '#5c3b1b' };

const polished = (metal: Metal) => new PolishedMaterial(METAL_COLOURS[metal]);
const OF_METAL: Record<Metal, THREE.Material> = {
  iron: plain(METAL_COLOURS.iron), steel: polished('steel'), blued: polished('blued'), silver: new PolishedMaterial(SILVER), gold: new PolishedMaterial(GOLD),
  black: plain(METAL_COLOURS.black, 0.3), star: new StarIronMaterial(METAL_COLOURS.star),
};
const OF_GRIP: Record<Exclude<Grip, 'plain'>, THREE.Material> = { leather: plain(GRIP_COLOURS.leather, 0.7), ash: plain(GRIP_COLOURS.ash), oak: plain(GRIP_COLOURS.oak) };

const isPolished = (material: THREE.Material) => material instanceof PolishedMaterial;

/** what `metal` is drawn with, whatever it is on */
export const ofMetal = (metal: Metal): THREE.Material => OF_METAL[metal];

/** What `metal` is drawn with, on something that is `own` in the original. Iron with a plain grip is the original's own thing,
 *  unless that is polished, as the King's sword is. */
export const metalOn = (own: THREE.Material, metal: Metal, grip: Grip): THREE.Material => (
  metal === 'iron' && grip === 'plain' && !isPolished(own) ? own : OF_METAL[metal]
);

/** What `grip` is drawn with. A plain one is as the original has it: of a colour of its own, or on what is polished from end
 *  to end, of the same metal as the rest. */
export const gripOn = (own: THREE.Material, metal: Metal, grip: Grip): THREE.Material => (
  grip !== 'plain' ? OF_GRIP[grip] : isPolished(own) ? OF_METAL[metal] : own
);
