// The tops of the bricks, in the bricks' own colour.
//
// The original game lays a small grey picture over the top of a brick, its studs seen from above, and another over its
// hollow underside, and the brick's colour shows through. The tool that took the models out of it kept the picture and
// not the colour under it, which it wrote down as white: so every brick had a white top, the green, the black and the red
// ones too. But a brick is of one colour, and its sides have theirs: its top is given the colour of the plain faces that
// share an edge with it. (In the original's own files of the workshop's 140 bricks, which still say, the two are the same
// for 838 of 840 such faces.)
import * as THREE from 'three';
import { pictureOn } from './modelPictures';

/** the pictures of a brick's top: its studs, those of a hollow brick, and the lettering of a stud alone */
const TOPS = new Set([1, 2, 5]);
/** those of its underside */
const UNDERSIDES = new Set([3, 4]);

/** The colour is looked for this near, in the files' units (eight a stud), where no plain face shares an edge with a top:
 *  an underside lies a wall's thickness inside its brick. */
const NEAR = 16;
/** two faces no further apart than this in height lie in one plane */
const LEVEL = 0.05;

/** some triangles of a model, which wear one material */
interface Surface {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** its corners: from the `from`th of the geometry to the one before the `to`th */
  from: number;
  to: number;
}

/** What the plain faces that share an edge with a top say of its colour, the best witnesses first: the sides of its own
 *  brick, which hang from it (an underside's stand on it); the faces in one plane with it, such as the rim round an
 *  underside; and those of the next brick, which stand on it. */
type Votes = [own: Tally, level: Tally, next: Tally];
type Tally = Map<THREE.Color, number>;

/** one flat face, wearing the picture of a top or an underside */
interface Top extends Pick<Surface, 'geometry' | 'from' | 'to'> {
  /** where its brick is, seen from it: 1 is below. In the files, heights grow downwards. */
  brick: 1 | -1;
  /** the height it lies at; NaN if it slants, and it cannot be told which of its neighbours is its own brick's */
  height: number;
  votes: Votes;
}

/** Gives the tops and the undersides of the bricks among `meshes`, which lie as they do in their file, their colours: of
 *  each mesh's own bricks and of those it touches. */
export function colourTops(meshes: readonly THREE.Mesh[]): void {
  const surfaces = meshes.flatMap(surfacesOf);
  const tops = surfaces.flatMap(topsOf);
  if (!tops.length) return;
  const plain = plainSurfaces(surfaces);
  takeVotes(tops, plain);
  for (const { geometry, material } of surfaces) {
    if (!wearsTop(material)) continue;
    material.vertexColors = true;
    if (!geometry.getAttribute('color')) {
      geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(3 * geometry.getAttribute('position').count).fill(1), 3));
    }
  }
  for (const top of tops) {
    const colour = elected(top.votes) ?? nearest(top, plain);
    if (!colour) continue;
    const colours = top.geometry.getAttribute('color');
    for (let i = top.from; i < top.to; i++) colours.setXYZ(i, colour.r, colour.g, colour.b);
  }
}

const wearsTop = (material: THREE.Material): boolean => {
  const picture = pictureOn(material);
  return picture !== null && (TOPS.has(picture) || UNDERSIDES.has(picture));
};

/** the surfaces of `mesh`, one to each of its materials. (A file's corners are never shared between triangles, and so a
 *  colour given to one face is given to no other: a geometry that does share them is left alone.) */
function surfacesOf({ geometry, material }: THREE.Mesh): Surface[] {
  if (geometry.index) return [];
  const count = geometry.getAttribute('position').count;
  if (!Array.isArray(material)) return [{ geometry, material, from: 0, to: count }];
  return geometry.groups.map((g) => ({ geometry, material: material[g.materialIndex ?? 0], from: g.start, to: g.start + g.count }));
}

interface Plain extends Surface { colour: THREE.Color }

/** the surfaces that are of a colour and wear no picture; two of the same colour have the same `colour` */
function plainSurfaces(surfaces: Surface[]): Plain[] {
  const known = new Map<string, THREE.Color>();
  return surfaces.flatMap((surface) => {
    const { color, map } = surface.material as THREE.MeshStandardMaterial;
    if (map || !color) return [];
    const name = color.toArray().join(' ');
    if (!known.has(name)) known.set(name, color);
    return [{ ...surface, colour: known.get(name)! }];
  });
}

/** The tops in `surface`. Each is a fan of triangles in the files: all start from its first corner, and each from there
 *  goes on along the edge the last one ended with. */
function topsOf(surface: Surface): Top[] {
  if (!wearsTop(surface.material)) return [];
  const { geometry, to } = surface, at = geometry.getAttribute('position');
  const same = (i: number, j: number): boolean => at.getX(i) === at.getX(j) && at.getY(i) === at.getY(j) && at.getZ(i) === at.getZ(j);
  const brick = TOPS.has(pictureOn(surface.material)!) ? 1 : -1;
  const tops: Top[] = [];
  for (let from = surface.from, end; from < to; from = end) {
    end = from + 3;
    while (end < to && same(end, from) && same(end + 1, end - 1)) end += 3;
    const { min, max } = new THREE.Box3().setFromPoints(cornersOf({ geometry, from, to: end }));
    tops.push({ geometry, from, to: end, brick, height: max.y - min.y < LEVEL ? min.y : NaN, votes: [new Map(), new Map(), new Map()] });
  }
  return tops;
}

function cornersOf({ geometry, from, to }: Pick<Surface, 'geometry' | 'from' | 'to'>): THREE.Vector3[] {
  const at = geometry.getAttribute('position');
  return Array.from({ length: to - from }, (_, i) => new THREE.Vector3().fromBufferAttribute(at, from + i));
}

/** every plain triangle that shares an edge with one of `tops` votes for its own colour there */
function takeVotes(tops: Top[], plain: Plain[]): void {
  const corners = new Map<number, number>(); // the tops' corners, numbered
  const edges = new Map<number, Top[]>(); // and which tops lie along the edge between two of them
  const edge = (a: number, b: number): number => (a < b ? a * 2 ** 24 + b : b * 2 ** 24 + a);
  for (const top of tops) {
    const at = top.geometry.getAttribute('position');
    const numbers: number[] = [];
    for (let i = top.from; i < top.to; i++) {
      const spot = spotOf(at, i);
      if (!corners.has(spot)) corners.set(spot, corners.size);
      numbers.push(corners.get(spot)!);
    }
    for (let i = 0; i < numbers.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const between = edge(numbers[i + k], numbers[i + (k + 1) % 3]);
        const along = edges.get(between);
        if (!along) edges.set(between, [top]); else if (!along.includes(top)) along.push(top);
      }
    }
  }
  const numbers: (number | undefined)[] = [];
  for (const { geometry, from, to, colour } of plain) {
    const at = geometry.getAttribute('position');
    for (let i = from; i < to; i += 3) {
      for (let k = 0; k < 3; k++) numbers[k] = corners.get(spotOf(at, i + k));
      for (let k = 0; k < 3; k++) {
        const a = numbers[k], b = numbers[(k + 1) % 3];
        if (a === undefined || b === undefined) continue;
        for (const top of edges.get(edge(a, b)) ?? []) {
          const below = (at.getY(i + (k + 2) % 3) - top.height) * top.brick;
          const tally = top.votes[below < -LEVEL ? 2 : below <= LEVEL ? 1 : 0]; // (a slanting one's neighbours are all its own)
          tally.set(colour, (tally.get(colour) ?? 0) + 1);
        }
      }
    }
  }
}

/** One number for the place of a corner. Two places have one only if they are the same: the files give each coordinate to
 *  so many digits, and no two sums of such with these weights come out alike. */
const spotOf = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number): number =>
  at.getX(i) + at.getY(i) * Math.SQRT2 + at.getZ(i) * Math.PI;

/** the colour with the most votes of the best witnesses there are */
function elected(votes: Votes): THREE.Color | undefined {
  const tally = votes.find((t) => t.size);
  let most = 0, colour: THREE.Color | undefined;
  tally?.forEach((n, c) => { if (n > most) { most = n; colour = c; } });
  return colour;
}

/** the colour of the plain face with the corner nearest to one of `top`'s, if there is one near */
function nearest(top: Top, plain: Plain[]): THREE.Color | undefined {
  const mine = cornersOf(top), round = new THREE.Box3().setFromPoints(mine).expandByScalar(NEAR), corner = new THREE.Vector3();
  let least = NEAR ** 2, colour: THREE.Color | undefined;
  for (const { geometry, from, to, colour: its } of plain) {
    const at = geometry.getAttribute('position');
    for (let i = from; i < to; i++) {
      if (!round.containsPoint(corner.fromBufferAttribute(at, i))) continue;
      for (const c of mine) {
        const d = c.distanceToSquared(corner);
        if (d < least) { least = d; colour = its; }
      }
    }
  }
  return colour;
}
