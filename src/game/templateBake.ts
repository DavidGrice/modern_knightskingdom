'use client';
// A world's bake (public/assets/worlds/*.glb: one of the original game's maps, everything on it in one piece) made ready
// to be drawn. React-free: three only.
//
// A bake lies on its back in its file: its heights grow downward, as in the parts it was built of (lib/obj/standUpright.ts
// stands those up). It is turned half round about the line that runs north and south through its middle, never mirrored:
// a mirrored one has all it was built of left for right, and the writing on it backwards.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isCloth, scaleWaves } from '@/lib/cloth';
import { isFlame } from '@/lib/flames';
import type { Tree } from '@/lib/land';
import { isTree } from '@/lib/landscape';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { UNIT } from '@/lib/scale';
import { castAndCatchShadows } from '@/lib/shadows';
import { BAKED_OVERHEAD, LEFT_OUT, PLATE_THICK, PLATES, ROADS, SET_ANEW, SET_OUT, type SetOut, type Triangles } from './data/bakes';
import { hemOf } from './cracks';
import { TEMPLATE_WORLD_SCALE, type WorldDestination } from './data/worlds';
import { indexGround } from './groundIndex';
import { missingGround } from './missingGround';
import { lotOf } from './realm/plan';
import { plantTrees } from './woods';

/** The bake of a place one visits, as loaded (`scene`), made ready: its `middle` at (0, 0, 0), without what is left out of
 *  it, and what is set out on it, and its roads, as large as beside a minifigure, however large the land is drawn. `land` is the ground there,
 *  in the eight worlds with what is missing from it, to the edge of its lot in the realm (missingGround.ts), and turned as it
 *  lies there; and `rest` what is no ground to stand on: what hangs overhead, the flags, the trees. (A tree is a print on an upright card, and a card that leans a
 *  little is, seen from above, a strip ten centimetres wide and ten metres up.) Both are drawn partly from what is `scene`'s
 *  own and partly from what is made here, so whoever draws them disposes of what they drew. `trees`: where those of an open
 *  world are, for its map. */
export function visitedBake(
  scene: THREE.Object3D, dest: Pick<WorldDestination, 'id' | 'middle' | 'worldScale' | 'quarters'>,
): { land: THREE.Object3D; rest: THREE.Object3D; trees: Tree[] } {
  const land = scene.clone(true), rest = new THREE.Group(), scale = dest.worldScale ?? TEMPLATE_WORLD_SCALE;
  const roads = plates(dest), overhead = BAKED_OVERHEAD[dest.id] ?? [];
  const out = [LEFT_OUT, SET_ANEW].flatMap((those) => Object.values(those[dest.id] ?? {}).flat()).concat(roads.flatMap(({ all }) => all));
  const times = UNIT / scale, things = Object.values(SET_OUT[dest.id] ?? {}).map((thing) => onTheGround(thing, times));
  meshesOf(land).forEach((mesh, i) => {
    resize(mesh, things, times);
    if (isTree(mesh.material) || isCloth(mesh)) {
      rest.add(mesh);
      return;
    }
    const whole = mesh.geometry, up = overhead.filter(([of]) => of === i), gone = [...out.filter(([of]) => of === i), ...up];
    const laid = roads.flatMap(({ runs, lie }) => {
      const theirs = runs.filter(([of]) => of === i);
      return theirs.length ? lie.map((at) => only((t) => isIn(theirs, t), whole).toNonIndexed().applyMatrix4(at)) : [];
    });
    if (laid.length) {
      const road = new THREE.Mesh(mergeGeometries(laid), mesh.material);
      road.name = `${mesh.name} road`;
      mesh.parent!.add(road);
    }
    if (gone.length) mesh.geometry = only((t) => !isIn(gone, t), whole);
    if (!mesh.geometry.index?.count && gone.length) mesh.removeFromParent(); // (nothing else is of that colour)
    if (!up.length) return;
    const hung = mesh.clone();
    hung.geometry = only((t) => isIn(up, t), whole).toNonIndexed(); // with no corners but its own, for its size's sake
    rest.add(hung);
  });
  const middle = new THREE.Vector3(...dest.middle ?? [0, 0, 0]);
  for (const part of [land, rest]) lay(part, middle, scale, dest.quarters);
  let trees: Tree[] = [];
  const lot = lotOf(dest.id);
  if (lot) { // (a challenge ground lies in a field: TemplateWorld.tsx)
    const ground = indexGround(land), hem = hemOf(land, ground), missing = missingGround(land, lot, ground);
    if (hem) rest.attach(hem);
    if (missing) land.attach(missing);
    trees = plantTrees(rest, indexGround(land));
  }
  return { land, rest, trees };
}

/** The kinds of plates that the roads of `dest` are laid with, each with where in the file the first of them is to `lie`. */
function plates({ id, middle: [mx, , mz] = [0, 0, 0], worldScale = TEMPLATE_WORLD_SCALE }: Pick<WorldDestination, 'id' | 'middle' | 'worldScale'>) {
  const road = ROADS[id], times = UNIT / worldScale;
  return Object.entries(PLATES[id] ?? {}).map(([kind, { at: [x, under, z], runs, all }]) => {
    const top = under - PLATE_THICK, size = new THREE.Vector3(times, (road.ground - top) / PLATE_THICK, times);
    const lie = road.laid.filter((plate) => plate.kind === kind).map((plate) => (
      new THREE.Matrix4().makeTranslation(mx - plate.x, road.ground, mz + plate.z).scale(size)
        .multiply(new THREE.Matrix4().makeRotationY(-plate.quarters * Math.PI / 2)) // (which is seen from below there: lay)
        .multiply(new THREE.Matrix4().makeTranslation(-x, -under, -z))));
    return { runs, all, lie };
  });
}

/** Where a thing lies in the file that is set out there, and what stands it on the ground so many `times` as large. */
function onTheGround({ box: [low, high], ground }: SetOut, times: number): { box: THREE.Box3; put: THREE.Matrix4 } {
  const box = new THREE.Box3(new THREE.Vector3().fromArray(low), new THREE.Vector3().fromArray(high)), { x, z } = box.getCenter(new THREE.Vector3());
  const fromItsFloor = new THREE.Matrix4().makeTranslation(-x, -box.max.y, -z); // (which is the highest number there)
  return { box, put: new THREE.Matrix4().makeTranslation(x, ground, z).scale(new THREE.Vector3(times, times, times)).multiply(fromItsFloor) };
}

/** Puts what `mesh` has of these `things` where they are to be. */
function resize(mesh: THREE.Mesh, things: readonly ReturnType<typeof onTheGround>[], times: number): void {
  const { position } = mesh.geometry.attributes, at = new THREE.Vector3(), theirs: number[] = [];
  let resized: THREE.BufferGeometry | null = null; // (what was loaded is to stay as it is)
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i);
    const thing = things.find(({ box }) => box.containsPoint(at));
    if (!thing) continue;
    resized ??= mesh.geometry.clone();
    at.applyMatrix4(thing.put);
    resized.attributes.position.setXYZ(i, at.x, at.y, at.z);
    theirs.push(i);
  }
  if (!resized) return;
  mesh.geometry = resized;
  resized.boundingBox = resized.boundingSphere = null;
  if (isCloth(mesh)) scaleWaves(resized, theirs, times);
  // (a flame knows of each of its corners how far that is from its middle)
  const flame = resized.getAttribute('flame');
  if (flame && materialsOf(mesh).some(isFlame)) for (const i of theirs) flame.setXYZ(i, flame.getX(i) * times, flame.getY(i) * times, flame.getZ(i) * times);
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

/** Lay `part` of a bake `scale` times as large, turned over, with the bake's own point `middle` at (0, 0, 0), and turned about that
 *  so many quarters, clockwise as it is seen from above. */
function lay(part: THREE.Object3D, middle: THREE.Vector3, scale: number, quarters = 0): void {
  for (const mesh of meshesOf(part)) {
    castAndCatchShadows(mesh);
    if (!mesh.geometry.getAttribute('normal')) mesh.geometry.computeVertexNormals();
    for (const material of materialsOf(mesh)) material.side = THREE.DoubleSide; // its triangles face either way
  }
  part.scale.set(-scale, -scale, scale); // two mirrors make a half turn, and leave whole numbers whole
  part.rotation.y = -quarters * (Math.PI / 2);
  part.position.copy(middle).multiply(part.scale).applyEuler(part.rotation).negate();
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
