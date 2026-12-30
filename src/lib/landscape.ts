// The original's landscapes: the grass, the rock, the sand, the snow and the water in them, and their trees.
//
// They wear pictures that nothing else does, and alone of all the original draws they have no shine to them: that is the
// plastic's (lib/plastic.ts).
import * as THREE from 'three';
import { cutOut } from './cardCutout';
import { DIMMED_BY_HAZE } from './flames';
import { pictureOn } from './modelPictures';

/** which pictures theirs are, as the original numbers them */
const FIRST = 171, LAST = 203;
/** which of those are a tree's, a row of trees' or a tuft of grass's, each on a card, and from which on they are water */
const CARDS: ReadonlySet<number> = new Set([171, 172, 173, 174, 175, 178, 179, 180, 181, 183, 191, 197]), WATER = 199;

/** A tree is a print on an upright card, or on two that cross. It is as light as the ground it stands on: were its cards lit
 *  as what they are, one would be bright and the one across it black, and by the evening the other way about. */
class TreeMaterial extends THREE.MeshLambertMaterial {
  /** (what `Material.clone` makes it with is nothing: it copies the rest into it) */
  constructor(card: THREE.Texture | null = null) {
    super({ map: card && cutOut(card), alphaTest: 0.5, side: THREE.DoubleSide });
    this.defines = { LIT_ALL_ROUND: '' }; // (by a fire at its foot too, which does not shine down on it: lib/lamps.ts)
  }

  override onBeforeCompile(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'fragmentShader'>): void {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( viewMatrix[ 1 ].xyz ); // up');
  }
}

/** the picture of a waterfall */
const FALL = 203;

/** Falling water is all glints and spray: its picture, which is mostly black, is added to the rock behind it. */
class FallMaterial extends THREE.MeshLambertMaterial {
  constructor(map: THREE.Texture | null = null) {
    super({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  }

  override onBeforeCompile(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'fragmentShader'>): void {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', DIMMED_BY_HAZE);
  }
}

export const isTree = (material: THREE.Material | THREE.Material[]): boolean => material instanceof TreeMaterial;

/** the pictures of its rock and its snow, and how much of a hillside one of them covers from side to side (metres) */
export const ROCKS: ReadonlyMap<number, number> = new Map([[185, 163], [186, 178], [187, 26], [188, 106], [190, 122], [198, 113]]);

/** whether this is what the land itself wears there: grass, rock, sand or snow */
export function isLand(material: THREE.Material): boolean {
  const picture = pictureOn(material);
  return picture !== null && picture >= FIRST && picture < WATER && !CARDS.has(picture);
}

/** What is worn in place of `material`, if the picture on that is one of a landscape's. Any other is worn as it is. */
export function dull(material: THREE.MeshStandardMaterial): THREE.Material {
  const picture = pictureOn(material);
  if (picture === null || picture < FIRST || picture > LAST) return material;
  const { name, map, transparent, opacity, depthWrite, side } = material;
  if (CARDS.has(picture)) return Object.assign(new TreeMaterial(map), { name });
  if (picture === FALL) return Object.assign(new FallMaterial(map), { name });
  return new THREE.MeshLambertMaterial({ name, map, transparent, opacity, depthWrite, side });
}
