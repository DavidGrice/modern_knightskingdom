// Polished metal, as the original game has it. King Leo's crown is gold and the great swords are silver by no colour of
// their own: the original has them mirror a small grey picture, of streaks of light and dark, as if that were what is
// round about, and tints what they show of it. So the streaks run over the metal as it turns, or as one walks round it.
//
// That picture is the original's, and not ours to give away. This one is made here, in the same tones.
import * as THREE from 'three';

/** the colours that the original tints it with */
export const GOLD = '#dec288', SILVER = '#ffffff';

/** so many dots across, and as many up. It repeats without a seam. */
const SIZE = 128;

/** the picture: upright streaks that lean and swell, light along the edges of each and dark in the middle of every other */
function drawSurroundings(): THREE.DataTexture {
  const dots = new Uint8Array(SIZE * SIZE), wave = (turns: number) => Math.sin(2 * Math.PI * turns);
  for (let i = 0; i < dots.length; i++) {
    const across = (i % SIZE) / SIZE, up = Math.floor(i / SIZE) / SIZE;
    const lean = 0.09 * wave(up + across) + 0.05 * wave(2 * up - across + 0.27) + 0.03 * wave(3 * up + 2 * across + 0.1);
    const streak = wave(2 * across + lean), edge = 1 - Math.abs(streak);
    dots[i] = 255 * (0.5 + 0.3 * edge ** 1.2 + 0.12 * edge ** 8 + 0.26 * Math.abs(streak) * wave(up + 2 * across + 0.14));
  }
  const picture = new THREE.DataTexture(dots, SIZE, SIZE, THREE.RedFormat);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  return picture;
}

const surroundings: { value: THREE.DataTexture | null } = { value: null };

/** `streak`: how light that is which a spot mirrors, once its `normal` is known. For a shader that `mirrorSurroundings` has had. */
export const STREAK = /* glsl */`
	float streak;
	{
		vec3 mirrored = inverseTransformDirection( reflect( isOrthographic ? vec3( 0.0, 0.0, - 1.0 ) : - normalize( vViewPosition ), normal ), viewMatrix );
		// (of these two each jumps where the circle closes, each in another place: the one that does not here is taken)
		float bearing = atan( mirrored.x, mirrored.z ) * RECIPROCAL_PI2, bearingToo = fract( bearing );
		if ( fwidth( bearingToo ) < fwidth( bearing ) ) bearing = bearingToo;
		// the picture goes three times round
		streak = texture2D( surroundings, vec2( 3.0 * bearing, 0.5 * mirrored.y ) ).r;
	}
`;

/** gives `shader` the picture */
export function mirrorSurroundings(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'fragmentShader'>): void {
  surroundings.value ??= drawSurroundings();
  shader.uniforms.surroundings = surroundings;
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform sampler2D surroundings;\nvoid main() {');
}

const MIRRORED = /* glsl */`
#include <normal_fragment_maps>
${STREAK}
	vec3 shows = diffuseColor.rgb * 0.7 * pow( streak, 2.2 );
	diffuseColor.rgb = vec3( 1.0 );
`;
/** It is as bright as the light is that falls there, but gold stays gold in the green light off a meadow. */
const LIT = /* glsl */`
#include <lights_fragment_end>
	reflectedLight.directDiffuse = shows * luminance( reflectedLight.directDiffuse );
	reflectedLight.indirectDiffuse = shows * luminance( reflectedLight.indirectDiffuse );
`;

export class PolishedMaterial extends THREE.MeshPhongMaterial {
  /** (what `Material.clone` makes it with is nothing: it copies the rest into it) */
  constructor(metal: THREE.ColorRepresentation = SILVER) {
    super({ color: metal, specular: 0x505050, shininess: 50, side: THREE.DoubleSide });
  }

  override onBeforeCompile(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'fragmentShader'>): void {
    mirrorSurroundings(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', MIRRORED)
      .replace('#include <lights_fragment_end>', LIT);
  }
}
