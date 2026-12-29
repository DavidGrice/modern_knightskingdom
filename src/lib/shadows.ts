import * as THREE from 'three';
import { isGlass } from './glass';
import { mendShader } from './mendShader';

// So that a face throws no shadow on itself, a spot on it is looked up in the shadow map from a little way off it. three goes
// along the way the face is turned. But the faces of the original's models are turned inwards as often as out, and such a
// one has all the more stripes of shadow on it: the way off is to the side the lamp is on.
mendShader('shadowmap_vertex', 'worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 )', /* glsl */`worldPosition
				- vec4( sign( ( directionalShadowMatrix[ i ] * vec4( shadowWorldNormal, 0.0 ) ).z ) * shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 )`);

// Things have shadows only so far round the player. They do not end there as if cut off: they fade out.
mendShader('shadowmap_pars_fragment', 'return mix( 1.0, shadow, shadowIntensity );', /* glsl */`vec2 inward = min( shadowCoord.xy, 1.0 - shadowCoord.xy );
		return mix( 1.0, shadow, shadowIntensity * smoothstep( 0.0, 0.1, min( inward.x, inward.y ) ) );`);

/** Whether what wears `material` casts a shadow. What is added to all that is behind it casts none: a flame, which is light, and
 *  a waterfall, which is glints and spray. Nor does thin glass, of whatever colour, which lets most of the light through. A
 *  jewel does, and thicker glass: the window with a knight on it. So does whatever wears something solid besides. */
export const castsShadow = (material: THREE.Material | THREE.Material[]): boolean => (
  [material].flat().some((one) => one.blending !== THREE.AdditiveBlending && !(isGlass(one) && one.opacity < 0.5 && !one.isJewel))
);

/** Has `mesh`, a part of a model, cast a shadow, if it casts one, and catch those of others. */
export function castAndCatchShadows(mesh: THREE.Mesh): void {
  mesh.castShadow = castsShadow(mesh.material);
  mesh.receiveShadow = true;
}
