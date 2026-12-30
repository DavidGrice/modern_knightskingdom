// What the crystals of the Jewel Deeps, the jewels cut from them and those in a weapon are of: they are lit from within, so that
// one finds them in the dark, and mirror what the original's jewels do (glass.ts). Unlike those they hide what is behind them, or
// nearly: a jewel that lies on metal, or on rock, would hardly have a colour of its own there.
import * as THREE from 'three';
import { mirrorSurroundings, STREAK } from './polish';

/** It shines in the colour that each thing of it has of its own, and no two of its sides are as bright. */
export class CrystalMaterial extends THREE.MeshStandardMaterial {
  constructor(more?: THREE.MeshStandardMaterialParameters) {
    super({ emissive: 'white', roughness: 0.18, metalness: 0, flatShading: true, side: THREE.DoubleSide, ...more });
  }

  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    mirrorSurroundings(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
${STREAK}
	float side = 0.5 + 0.5 * sin( dot( inverseTransformDirection( normal, viewMatrix ), vec3( 5.3, 3.7, 7.9 ) ) );
	totalEmissiveRadiance *= diffuseColor.rgb * ( 0.3 + 0.8 * side + 0.35 * streak * streak );`);
  }
}

/** ...and one that is set in metal: of a deeper colour, its facets further apart from one another in tone, with a flash on
 *  whichever of them mirrors the light just now. */
export class SetJewelMaterial extends CrystalMaterial {
  override onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms): void {
    super.onBeforeCompile(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', /* glsl */`
	totalEmissiveRadiance += mix( diffuseColor.rgb, vec3( 1.0 ), 0.4 ) * 0.7 * smoothstep( 0.72, 0.95, streak );
	diffuseColor.rgb *= 0.12 + 0.55 * side * side;
	#include <lights_physical_fragment>
	material.specularColor *= 0.35;`);
  }
}
