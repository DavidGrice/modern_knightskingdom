// The plastic that all of the original's bricks and people are of: strong plain colours, with a soft shine on them.
//
// Much of how a brick looks is what it mirrors, and of a black one that is all there is to see of its shape. three has a
// surface mirror its lamps, but not the light that comes from all round it, unless that is given as a picture of the
// surroundings, which every spot on the screen would have to look up. The game's light from all round is of two colours, the
// sky's and the ground's, and what is mirrored of it needs no picture: a face shows more of the sky, or of the ground, as it
// is looked at from one side or the other, and the more of it the flatter one looks along it.
//
// Only what lies level mirrors little to whoever looks along it, of the sun too: bricks and base plates have studs there, and
// are hollow beneath. (Water, which is smoother than plastic, is neither.)
import { mendShader } from './mendShader';

mendShader('lights_fragment_begin', 'vec3 radiance = vec3( 0.0 );', /* glsl */`vec3 radiance = ambientLightColor * RECIPROCAL_PI;

	#if NUM_HEMI_LIGHTS > 0

		vec3 mirroredFrom = reflect( - geometryViewDir, geometryNormal );

		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {

			radiance += getHemisphereLightIrradiance( hemisphereLights[ i ], mirroredFrom ) * RECIPROCAL_PI;

		}
		#pragma unroll_loop_end

	#endif

	float level = abs( dot( geometryNormal, viewMatrix[ 1 ].xyz ) );
	float lookedAlong = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) );
	float mirrored = 1.0 - 0.75 * level * lookedAlong * smoothstep( 0.3, 0.45, material.roughness );
	radiance *= mirrored;
	reflectedLight.directSpecular *= mirrored;
`);

/** What makes a material plastic. (The original has one number for how sharp the shine is on all its bricks and people, 50;
 *  this is as sharp.) */
export const PLASTIC = { roughness: 0.45, metalness: 0 } as const;
