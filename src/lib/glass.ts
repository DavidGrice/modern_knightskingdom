// Glass and jewels, as the original game has them.
//
// It draws every pane twice, as what it is: a side turned to you and a side turned away, of which only the first shows. Such a
// side covers three eighths of what is behind it with its own colour. A jewel is glass that shines: on top of its colour it
// mirrors the streaks of light and dark that the polished metals mirror (lib/polish.ts). The one that lies about by itself
// has both its sides for either way to look, so that its far facets show through the near ones.
//
// What of a model is glass and what a jewel, tools/model-parts.py found in the original's own files (lib/modelColours.ts).
import * as THREE from 'three';
import { mirrorSurroundings, STREAK } from './polish';

/** how much of what is behind it one side of the original's glass hides (measured on the original's own picture of a window) */
const HIDES = 0.38;

/** Somebody who looks at them from outside sees the backs of the original's facets: that is the way round they are wound. (And
 *  no material can say so by its `side`: whoever draws the original's models sets that, for the sake of all else in them.) */
const FROM_OUTSIDE = /* glsl */`
#include <clipping_planes_fragment>
	if ( gl_FrontFacing ) discard;
`;

/** The original adds what a jewel mirrors to its colour, as numbers for the screen. */
const SPARKLING = /* glsl */`
#include <normal_fragment_maps>
${STREAK}
	diffuseColor.rgb = pow( min( pow( diffuseColor.rgb, vec3( 1.0 / 2.2 ) ) + pow( sparkle, vec3( 1.0 / 2.2 ) ) * streak, 1.0 ), vec3( 2.2 ) );
`;

/** Three eighths of a screen's numbers, that is, which is all that the original knows. The game does the same where it draws to
 *  the screen itself. But mostly it draws light first, and only what comes of that goes to the screen (PostProcessing.tsx):
 *  mixed there in the same shares, a clear pane hides two thirds of a dark room, and a ruby next to nothing of a white wall. For
 *  light is about such a number to the power of 1.5, and a mix of the one is no mix of the other. The two agree before black if
 *  so much of a pane's own light is added as is left of it there; and before something bright (0.5) if so much of what is behind
 *  it comes through as is wanting then. That is more where the pane itself is bright, and so another part of each colour. But
 *  the graphics card can only let one part through of all three, and nearest comes that of the one which the pane has least of.
 *  So it looks much the same on all settings, not quite: a sunlit pane before black is lighter in light, and a ruby before white
 *  paler. (Of the haze between, a pane takes on as much as it hides of what is behind it, for that is as hazy as the pane is: so
 *  it is gone where all else is.) */
const THINNED = /* glsl */`
	float share = gl_FragColor.a;
	if ( linearToOutputTexel( vec4( 0.5 ) ).r > 0.6 ) {
		gl_FragColor.rgb *= share;
	} else {
		float least = pow( max( min( gl_FragColor.r, min( gl_FragColor.g, gl_FragColor.b ) ), 0.0 ), 1.0 / 1.5 );
		float through = ( pow( share * least + ( 1.0 - share ) * 0.5, 1.5 ) - pow( share * least, 1.5 ) ) / pow( 0.5, 1.5 );
		gl_FragColor = vec4( gl_FragColor.rgb * pow( share, 1.5 ), 1.0 - min( through, 1.0 ) );
	}
${THREE.ShaderChunk.fog_fragment.replace('fogColor', 'fogColor * gl_FragColor.a')}`;

export class GlassMaterial extends THREE.MeshStandardMaterial {
  /** the colour that a jewel tints what it mirrors with; black for a plain pane, which mirrors nothing */
  readonly sparkle = new THREE.Color(0);

  constructor() {
    // (it hides nothing for good: what is behind it may be drawn later, and both its sides at once, for it has but one to show)
    super({ transparent: true, opacity: HIDES, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  }

  get isJewel(): boolean {
    return this.sparkle.getHex() !== 0;
  }

  override copy(source: THREE.MeshStandardMaterial): this {
    super.copy(source);
    if (source instanceof GlassMaterial) this.sparkle.copy(source.sparkle);
    return this;
  }

  override onBeforeCompile(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'uniforms' | 'fragmentShader'>): void {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', FROM_OUTSIDE)
      .replace('#include <fog_fragment>', THINNED)
      .replace('#include <premultiplied_alpha_fragment>', '');
    if (!this.isJewel) return;
    mirrorSurroundings(shader);
    shader.uniforms.sparkle = { value: this.sparkle };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 sparkle;\nvoid main() {')
      .replace('#include <normal_fragment_maps>', SPARKLING);
  }

  override customProgramCacheKey(): string {
    return this.isJewel ? 'jewel' : 'glass';
  }
}

/** What a jewel is besides glass: how it is tinted what it mirrors, and whether its facets are cut flat, or polished round. */
export interface Jewel {
  readonly tint: string;
  readonly cut: boolean;
}

/** `material`, a plain or a printed one, as glass of the same look. (Our files have only a few of the original's kinds of glass
 *  see-through already, as thin as they are meant.) */
export function glassOf(material: THREE.MeshStandardMaterial, jewel?: Jewel): GlassMaterial {
  const glass = new GlassMaterial(), { transparent, opacity, premultipliedAlpha, depthWrite, side, forceSinglePass } = glass;
  glass.copy(material);
  Object.assign(glass, { transparent, premultipliedAlpha, depthWrite, side, forceSinglePass, opacity: material.opacity < 1 ? material.opacity : opacity });
  if (jewel) {
    glass.sparkle.set(`#${jewel.tint}`);
    glass.flatShading = jewel.cut;
  }
  return glass;
}

export const isGlass = (material: THREE.Material): material is GlassMaterial => material instanceof GlassMaterial;
