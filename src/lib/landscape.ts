// The original's landscapes: the grass, the rock, the sand, the snow and the water in them, and their trees.
//
// They wear pictures that nothing else does, and alone of all the original draws they have no shine to them: that is the
// plastic's (lib/plastic.ts).
import * as THREE from 'three';
import { cutOut } from './cardCutout';
import { pictureOn } from './modelPictures';

/** which pictures theirs are, as the original numbers them */
const FIRST = 171, LAST = 203;
/** and which of those are a tree's, a row of trees' or a tuft of grass's, each on a card */
const CARDS: ReadonlySet<number> = new Set([171, 172, 173, 174, 175, 178, 179, 180, 181, 183, 191, 197]);

/** A tree is a print on an upright card, or on two that cross. It is as light as the ground it stands on: were its cards lit
 *  as what they are, one would be bright and the one across it black, and by the evening the other way about. */
class TreeMaterial extends THREE.MeshLambertMaterial {
  /** (what `Material.clone` makes it with is nothing: it copies the rest into it) */
  constructor(card: THREE.Texture | null = null) {
    super({ map: card && cutOut(card), alphaTest: 0.5, side: THREE.DoubleSide });
  }

  override onBeforeCompile(shader: Pick<THREE.WebGLProgramParametersWithUniforms, 'fragmentShader'>): void {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( viewMatrix[ 1 ].xyz ); // up');
  }
}

export const isTree = (material: THREE.Material | THREE.Material[]): boolean => material instanceof TreeMaterial;

/** What is worn in place of `material`, if the picture on that is one of a landscape's. Any other is worn as it is. */
export function dull(material: THREE.MeshStandardMaterial): THREE.Material {
  const picture = pictureOn(material);
  if (picture === null || picture < FIRST || picture > LAST) return material;
  const { name, map, transparent, opacity, depthWrite, side } = material;
  if (CARDS.has(picture)) return Object.assign(new TreeMaterial(map), { name });
  return new THREE.MeshLambertMaterial({ name, map, transparent, opacity, depthWrite, side });
}
