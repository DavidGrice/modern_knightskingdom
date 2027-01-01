// One of the original's models in the colors of another house. It built Cedric's castle of the same pieces as King Leo's, blue and gold and
// white, with the lion over the gate; here the same pieces are his: black, gray and red, with the bull.
//
// Nobody lists which part becomes what. A color is told by what it is: a blue is black in his castle, whichever of the original's four
// blues it was, a yellow a dark gray, and a flag that was blue is red. So any model can be had in it, also one with colors that no
// other has.
import * as THREE from 'three';
import { pixelsOf, remade, type Pixels } from './cardCutout';
import { isCloth } from './cloth';
import { isFlame } from './flames';
import { isGlass } from './glass';
import { materialsOf, meshesOf } from './meshesOf';
import { pictureOn } from './modelPictures';
import { PolishedMaterial } from './polish';

/** whose colors a thing is in, if not in its own: Cedric's */
export type Livery = 'bull';

/** the colors of Cedric's house, as a screen has them */
export const BULLS = { black: '#26272b', red: '#8f1a1c', gray: '#4c4d52', wood: '#30241d', grass: '#2f352a' } as const;
const { black: BLACK, red: RED, gray: GRAY, wood: WOOD, grass: GRASS } = Object.fromEntries(Object.entries(BULLS).map(([name, of]) => [name, new THREE.Color(of)])) as Record<keyof typeof BULLS, THREE.Color>;

/** what a color looks like: so many degrees round the circle from red, how much of a color it is, and how light, 0 to 1 */
const told = { h: 0, s: 0, l: 0 };
/** What `colour` is in Cedric's castle: of a brick, or of something that waves or that one sees through (`bright`), which is in red what
 *  is black in stone. */
export function inTheBulls(colour: THREE.Color, bright = false, into = new THREE.Color()): THREE.Color {
  const { h, s, l } = colour.getHSL(told, THREE.SRGBColorSpace), turn = h * 360;
  // white, gray and black stay that, and all of it is darker: white is the gray of old stone, and black what it was
  if (s < 0.2 || l < 0.06) return into.setHSL(0.63, 0.04, l < 0.12 ? l : 0.12 + (l - 0.12) * 0.36, THREE.SRGBColorSpace);
  if (turn < 14 || turn >= 330) return into.copy(RED);
  if (bright && turn < 72) return into.copy(BLACK);
  // (a brown is an orange with little light in it)
  if (turn < 45 && l < 0.36) return into.copy(WOOD);
  if (turn < 72) return into.copy(s > 0.75 && l > 0.42 ? RED : GRAY);
  if (turn < 170) return into.copy(GRASS);
  return into.copy(bright ? RED : BLACK);
}

/** the pictures of a brick's top and of its underside: they are gray, and take the color of the corners */
const STUDS: ReadonlySet<number | null> = new Set([1, 2, 3, 4, 5]);
/** A round spot on a picture: where its middle is, from the left and from the top, and half its breadth and its height, as shares of the
 *  picture's. */
interface Spot { x: number; y: number; w: number; h: number }
/** the pictures with King Leo's lion on them, and where he is on each: on a tower's shield, on the war banner and on the one over the gate */
const LIONS: ReadonlyMap<number | null, Spot> = new Map([
  [80, { x: 0.5, y: 0.46, w: 0.4, h: 0.44 }], [81, { x: 0.5, y: 0.47, w: 0.33, h: 0.36 }], [85, { x: 0.5, y: 0.41, w: 0.36, h: 0.38 }],
]);
/** the flag of Cedric's house, and where the bull is on that: in a ring */
const FLAG = 91, BULL: Spot = { x: 0.336, y: 0.515, w: 0.25, h: 0.395 };

/** the picture with the bull on it, taken from `model`, one of the original's that flies his flag */
export function bullOn(model: THREE.Object3D): THREE.Texture | undefined {
  const flies = meshesOf(model).flatMap(materialsOf).find((material) => pictureOn(material) === FLAG && !!(material as THREE.MeshStandardMaterial).map);
  return (flies as THREE.MeshStandardMaterial | undefined)?.map ?? undefined;
}

/** every picture that has been painted over, by what it was made of: a tower's is on two of them */
const over = new WeakMap<THREE.Source, THREE.Texture>();
/** `picture` in the livery: each of its dots by its color, and where the lion was, the bull */
function repainted(picture: THREE.Texture, number: number | null, bull?: THREE.Texture): THREE.Texture {
  const lion = LIONS.get(number), known = over.get(picture.source);
  if (known) return known;
  const mine = remade(picture, (pixels) => {
    const { data } = pixels, is = new THREE.Color(), was = new Map<number, number>();
    let last = -1, now = 0;
    for (let k = 0; k < data.length; k += 4) {
      const name = (data[k] << 16) | (data[k + 1] << 8) | data[k + 2];
      if (name !== last) {
        if (!was.has(name)) was.set(name, inTheBulls(is.setHex(name), !!lion, is).getHex());
        now = was.get(last = name)!;
      }
      data[k] = now >> 16; data[k + 1] = (now >> 8) & 255; data[k + 2] = now & 255;
    }
    if (lion && bull) setInto(pixels, lion, pixelsOf(bull.image), BULL);
  });
  over.set(picture.source, mine);
  return mine;
}
/** Puts what is in the round spot `from` of one picture into the round spot `to` of another. */
function setInto({ data, width, height }: Pixels, to: Spot, of: Pixels, from: Spot): void {
  /** (each dot is the mean of so many by so many looks into the other, which is finer) */
  const LOOKS = 3;
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      if (((((i + 0.5) / width - to.x) / to.w) ** 2 + (((j + 0.5) / height - to.y) / to.h) ** 2) > 1) continue;
      const sum = [0, 0, 0];
      for (let look = 0; look < LOOKS * LOOKS; look++) {
        const u = ((i + ((look % LOOKS) + 0.5) / LOOKS) / width - to.x) / to.w, v = ((j + (Math.floor(look / LOOKS) + 0.5) / LOOKS) / height - to.y) / to.h;
        const x = Math.max(0, Math.min(of.width - 1, Math.floor((from.x + u * from.w) * of.width))), y = Math.max(0, Math.min(of.height - 1, Math.floor((from.y + v * from.h) * of.height)));
        // (what is cut out of a flag was black)
        const k = 4 * (y * of.width + x), there = of.data[k + 3] > 127;
        for (const c of [0, 1, 2]) sum[c] += there ? of.data[k + c] : 0;
      }
      const at = 4 * (j * width + i);
      for (const c of [0, 1, 2]) data[at + c] = sum[c] / LOOKS ** 2;
      data[at + 3] = 255;
    }
  }
}

/** `geometry` with its corners' colors in the livery */
function recoloured(geometry: THREE.BufferGeometry, bright: boolean): THREE.BufferGeometry {
  const own = geometry.getAttribute('color'), mine = new Float32Array(3 * own.count), was = new THREE.Color(), now = new THREE.Color();
  // (many corners in a row are of one color)
  let last = '';
  for (let i = 0; i < own.count; i++) {
    const [r, g, b] = [own.getX(i), own.getY(i), own.getZ(i)], name = `${r} ${g} ${b}`;
    if (name !== last) inTheBulls(was.setRGB(r, g, b), bright, now);
    last = name;
    now.toArray(mine, 3 * i);
  }
  const copy = geometry.clone();
  copy.setAttribute('color', new THREE.BufferAttribute(mine, 3));
  return copy;
}

/** Puts `model`, a copy that is nobody else's yet, into the livery, with the `bull` for the lion. Whatever of it changes is its own after
 *  that; its fire and its polished metal stay as they were. */
export function inLivery<T extends THREE.Object3D>(model: T, bull?: THREE.Texture): T {
  const worn = new Map<THREE.Material, THREE.Material>();
  for (const mesh of meshesOf(model)) {
    const waves = isCloth(mesh), isTinted = mesh.geometry.hasAttribute('color');
    const wear = (material: THREE.Material): THREE.Material => {
      if (isFlame(material) || material instanceof PolishedMaterial) return material;
      let coat = worn.get(material) as THREE.MeshStandardMaterial | undefined;
      if (coat) return coat;
      coat = material.clone() as THREE.MeshStandardMaterial;
      const picture = pictureOn(material);
      // (what a picture is printed on only dims it, and white under colored corners says nothing)
      if (coat.map && !STUDS.has(picture)) coat.map = repainted(coat.map, picture, bull);
      else if (!(coat.vertexColors && isTinted)) inTheBulls(coat.color, waves || isGlass(material), coat.color);
      worn.set(material, coat);
      return coat;
    };
    const [first] = materialsOf(mesh) as THREE.MeshStandardMaterial[];
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(wear) : wear(mesh.material);
    if (mesh.material !== first && first.vertexColors && isTinted && (!first.map || STUDS.has(pictureOn(first)))) mesh.geometry = recoloured(mesh.geometry, waves);
  }
  return model;
}
