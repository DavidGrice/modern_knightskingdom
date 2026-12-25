// Wave 62.4 · colour-keyed "card" sprites: a tree or a grass tuft printed on a flat background (white, pure red, grey,
// near black or dark green), which the original 2000 game drew with that background keyed out. The textures carry no
// alpha channel at all (checked in the destination bakes and in the original extraction alike: spr171-183, spr191 and
// spr197 are 3-channel PNGs), and the background is ONE exact colour that also fills the gaps between a conifer's tiers.
// A material drawn from one as it is shows the tree on an opaque rectangle; this gives it the cut-out the background
// stood for. Pictures on bricks have such places too, and the original always drew those black: the bull's flag is cut
// along its flames, the lion's banner to a shield, a bush to its leaves, and a lattice has nothing between its bars.
//
// Keyed by the caller — never applied to every texture with a plain border: decals and backdrops (a LEGO stud on white,
// the stone strips on green) have one too, and must stay as they are.
import * as THREE from 'three';
import { pictureOn } from './modelPictures';

type Colour = readonly [r: number, g: number, b: number];

/**
 * Key a card's background out of its RGBA pixels, in place. The key is the corner pixel's colour, unless another is given
 * (every card sprite's border is all background). Each pixel of exactly that colour gets alpha 0 and the mean colour of the
 * pixels kept, so the texels that filtering blends into the cut-out's edge stay the tree's colour instead of fringing it
 * white or red. Exactly, because the shadows of a tree on black or dark green are nearly that colour: a tenth of such a tree
 * would go too. (GLTFLoader decodes its images without colour conversion, so what is here is what the file says.) Returns
 * how many pixels were cut.
 */
export function keyOutCardBackground(rgba: Uint8Array | Uint8ClampedArray, [kr, kg, kb]: Colour = [rgba[0], rgba[1], rgba[2]]): number {
  const isKey = (k: number) => rgba[k] === kr && rgba[k + 1] === kg && rgba[k + 2] === kb;
  let r = 0, g = 0, b = 0, kept = 0;
  for (let k = 0; k < rgba.length; k += 4) {
    if (isKey(k)) continue;
    r += rgba[k]; g += rgba[k + 1]; b += rgba[k + 2]; kept++;
  }
  const fill = kept ? [Math.round(r / kept), Math.round(g / kept), Math.round(b / kept)] : [kr, kg, kb];
  let cut = 0;
  for (let k = 0; k < rgba.length; k += 4) {
    if (!isKey(k)) continue;
    rgba[k] = fill[0]; rgba[k + 1] = fill[1]; rgba[k + 2] = fill[2]; rgba[k + 3] = 0;
    cut++;
  }
  return cut;
}

type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };

/** a texture image's RGBA pixels: a DataTexture's as they are (copied), anything drawable read back through a canvas */
function pixelsOf(image: unknown): Pixels {
  const px = image as Partial<Pixels>;
  if (px.data && px.width && px.height) return { data: new Uint8Array(px.data), width: px.width, height: px.height };
  const source = image as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const read = ctx.getImageData(0, 0, source.width, source.height);
  return { data: new Uint8Array(read.data.buffer), width: read.width, height: read.height };
}

/**
 * A copy of `card` with its background cut out: the key turned to alpha 0. (Whoever wears it tests for alpha 0.5 and does
 * not blend, so that it sorts and writes depth like any opaque mesh, and its shadow is cut out too.) It is a DataTexture
 * rather than a canvas because a canvas premultiplies alpha and would lose the fill colour under the cut; every other
 * setting (flipY, colour space, wrapping, filtering) is the card's own, so the image lands on the mesh exactly as before.
 */
export function cutOut(card: THREE.Texture, key?: Colour): THREE.DataTexture {
  const { data, width, height } = pixelsOf(card.image);
  keyOutCardBackground(data, key);
  const cut = new THREE.DataTexture().copy(card);
  cut.source = new THREE.Source({ data, width, height });
  cut.format = THREE.RGBAFormat;
  cut.type = THREE.UnsignedByteType;
  cut.needsUpdate = true;
  return cut;
}

const BLACK: Colour = [0, 0, 0];

/** The original's pictures that have a shape, and the colour of the bricks below them. That shows in what is printed, for
 *  the original multiplies the two: a bush is a white print on green, and a lattice a grey one on black. */
const SHAPES: ReadonlyMap<number, string> = new Map([
  [9, '#101010'], // a swarm of bats
  [85, '#ffffff'], // the lion's banner
  [91, '#ffffff'], // the bull's flag
  [161, '#101010'], // a lattice window
  [264, '#006c13'], // the leaves of a bush
]);

/** Cuts what wears `material` to the shape of the picture on that, if it is one of those that have one. */
export function cutToShape(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const below = SHAPES.get(pictureOn(material) ?? 0);
  if (!material.map || !below) return material;
  material.color.set(below);
  return Object.assign(material, { map: cutOut(material.map, BLACK), alphaTest: 0.5 });
}
