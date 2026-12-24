'use client';
// A world's bake (public/assets/worlds/*.glb: one of the original game's maps, everything on it in one piece) made ready
// to be drawn. React-free: three only.
//
// A bake lies on its back in its file: its heights grow downward, as in the parts it was built of (lib/obj/normalize.ts
// stands those up). It is turned half round about the line that runs north and south through its middle, never mirrored:
// a mirrored one has all it was built of left for right, and the writing on it backwards.
import * as THREE from 'three';
import { cutOutCardMaterial } from '@/lib/cardCutout';
import { BAKED_CARDS, BAKED_FIGURES, type BakedFigure } from './data/bakes';
import { TEMPLATE_WORLD_SCALE } from './data/worlds';
import { indexGround } from './groundIndex';

/** The bake of a place one visits, as loaded (`scene`), made ready: its middle at 0, its lowest point at height 0. Its
 *  trees come apart from its land, for they are no ground to stand on: a tree is a print on an upright card, and a card
 *  that leans a little is, seen from above, a strip ten centimetres wide and ten metres up. Both are drawn partly from what
 *  is `scene`'s own and partly from what is made here, so whoever draws them disposes of what he drew. */
export function visitedBake(scene: THREE.Object3D, dest: { id: string; worldScale?: number }): { land: THREE.Object3D; trees: THREE.Object3D } {
  const land = scene.clone(true), trees = new THREE.Group();
  const box = new THREE.Box3().setFromObject(land), middle = box.getCenter(new THREE.Vector3());
  middle.y = box.max.y; // the lowest, once it is turned over
  const cards = BAKED_CARDS[dest.id], figures = BAKED_FIGURES[dest.id];
  meshesOf(land).forEach((mesh, i) => {
    if (cards?.includes(i)) {
      for (const material of materialsOf(mesh)) cutOutCardMaterial(material as THREE.MeshStandardMaterial);
      trees.add(mesh);
    } else if (figures) mesh.geometry = withoutFigures(mesh.geometry, figures, middle);
  });
  for (const part of [land, trees]) lay(part, middle, dest.worldScale ?? TEMPLATE_WORLD_SCALE);
  return { land, trees };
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
    mesh.castShadow = mesh.receiveShadow = true;
    if (!mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals();
    for (const material of materialsOf(mesh)) material.side = THREE.DoubleSide; // its triangles face either way
  }
  part.scale.set(-scale, -scale, scale); // two mirrors make a half turn, and leave whole numbers whole
  part.position.copy(middle).multiply(part.scale).negate();
}

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
  return meshes;
}
const materialsOf = (mesh: THREE.Mesh): THREE.Material[] => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

/** `geometry` without the triangles that lie wholly inside a figure's box; itself, where there are none */
function withoutFigures(geometry: THREE.BufferGeometry, figures: readonly BakedFigure[], middle: THREE.Vector3): THREE.BufferGeometry {
  // the boxes as they lie in the file: on its back
  const boxes = figures.map(({ min, max }) => new THREE.Box3(
    new THREE.Vector3(middle.x - max[0], middle.y - max[1], middle.z + min[2]),
    new THREE.Vector3(middle.x - min[0], middle.y - min[1], middle.z + max[2]),
  ));
  const { index, attributes: { position } } = geometry, count = index ? index.count : position.count;
  const corner = new THREE.Vector3(), kept: number[] = [];
  const cornerAt = (i: number): number => (index ? index.getX(i) : i);
  const within = (box: THREE.Box3, i: number): boolean => box.containsPoint(corner.fromBufferAttribute(position, cornerAt(i)));
  for (let i = 0; i < count; i += 3) {
    if (!boxes.some((box) => within(box, i) && within(box, i + 1) && within(box, i + 2))) {
      kept.push(cornerAt(i), cornerAt(i + 1), cornerAt(i + 2));
    }
  }
  if (kept.length === count) return geometry;
  const rest = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) rest.setAttribute(name, attribute);
  rest.setIndex(kept);
  return rest;
}
