'use client';
// A world's bake (public/assets/worlds/*.glb: one of the original game's maps, everything on it in one piece) made ready
// to be drawn. React-free: three only.
//
// A bake lies on its back in its file: its heights grow downward, as in the parts it was built of (lib/obj/normalize.ts
// stands those up). It is turned half round about the line that runs north and south through its middle, never mirrored:
// a mirrored one has all it was built of left for right, and the writing on it backwards.
import * as THREE from 'three';
import { cutOutCardMaterial } from '@/lib/cardCutout';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { castAndCatchShadows } from '@/lib/shadows';
import { BAKED_CARDS, BAKED_OVERHEAD, LEFT_OUT, type Triangles } from './data/bakes';
import { TEMPLATE_WORLD_SCALE, type WorldDestination } from './data/worlds';
import { indexGround } from './groundIndex';

/** The bake of a place one visits, as loaded (`scene`), made ready: its `middle` at (0, 0, 0), and without what is left out
 *  of it. `land` is the ground there, and `rest` what is no ground to stand on: what hangs overhead, and the trees. (A tree is a
 *  print on an upright card, and a card that leans a little is, seen from above, a strip ten centimetres wide and ten metres
 *  up.) Both are drawn partly from what is `scene`'s own and partly from what is made here, so whoever draws them disposes of
 *  what he drew. */
export function visitedBake(scene: THREE.Object3D, dest: Pick<WorldDestination, 'id' | 'middle' | 'worldScale'>): { land: THREE.Object3D; rest: THREE.Object3D } {
  const land = scene.clone(true), rest = new THREE.Group();
  const cards = BAKED_CARDS[dest.id], out = Object.values(LEFT_OUT[dest.id] ?? {}).flat(), overhead = BAKED_OVERHEAD[dest.id] ?? [];
  meshesOf(land).forEach((mesh, i) => {
    if (cards?.includes(i)) {
      for (const material of materialsOf(mesh)) cutOutCardMaterial(material as THREE.MeshStandardMaterial);
      rest.add(mesh);
      return;
    }
    const whole = mesh.geometry, up = overhead.filter(([of]) => of === i), gone = [...out.filter(([of]) => of === i), ...up];
    if (gone.length) mesh.geometry = only((t) => !isIn(gone, t), whole);
    if (!up.length) return;
    const hung = mesh.clone();
    hung.geometry = only((t) => isIn(up, t), whole).toNonIndexed(); // with no corners but its own, for its size's sake
    rest.add(hung);
  });
  const middle = new THREE.Vector3(...dest.middle ?? [0, 0, 0]);
  for (const part of [land, rest]) lay(part, middle, dest.worldScale ?? TEMPLATE_WORLD_SCALE);
  return { land, rest };
}

/** The homestead's meadow (template-09): one level field. What lies at height 0 is its middle, where the homestead is, and
 *  not its lowest point: whatever is drawn at a height of its own at home (the road's tiles, 2 cm up) would lie buried
 *  under the grass for the sake of some hollow 3 km off. */
export function meadowBake(scene: THREE.Object3D): THREE.Object3D {
  const bake = scene.clone(true);
  const middle = new THREE.Box3().setFromObject(bake).getCenter(new THREE.Vector3());
  middle.y = indexGround(bake).heightAt(middle.x, middle.z) ?? middle.y;
  lay(bake, middle, TEMPLATE_WORLD_SCALE);
  return bake;
}

/** Lay `part` of a bake `scale` times as large, turned over, with the bake's own point `middle` at (0, 0, 0). */
function lay(part: THREE.Object3D, middle: THREE.Vector3, scale: number): void {
  for (const mesh of meshesOf(part)) {
    castAndCatchShadows(mesh);
    if (!mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals();
    for (const material of materialsOf(mesh)) material.side = THREE.DoubleSide; // its triangles face either way
  }
  part.scale.set(-scale, -scale, scale); // two mirrors make a half turn, and leave whole numbers whole
  part.position.copy(middle).multiply(part.scale).negate();
}

/** whether the triangle `t` is one of these */
const isIn = (triangles: readonly Triangles[], t: number) => triangles.some(([, first, count]) => t >= first && t < first + count);

/** a geometry of only those triangles of `geometry` that are `wanted` */
function only(wanted: (triangle: number) => boolean, geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const { index, attributes } = geometry, count = (index ?? attributes.position).count / 3;
  const kept: number[] = [];
  for (let t = 0; t < count; t++) {
    if (wanted(t)) for (let i = 3 * t; i < 3 * t + 3; i++) kept.push(index ? index.getX(i) : i);
  }
  const part = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(attributes)) part.setAttribute(name, attribute);
  return part.setIndex(kept);
}
