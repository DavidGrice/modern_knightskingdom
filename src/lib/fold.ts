// A model in as few meshes as it can do with.
//
// The original's models have a mesh to each of their colours and pictures, and a piece of the game's may be built of dozens
// of them. To be drawn costs a mesh far more than its triangles do: each is told to the graphics card by itself, and once
// more for its shadow. So what looks the same is made one mesh here. All that is plain does, of whatever colour, once its
// colour is on its corners. What is no such plastic stays as it is: fire, cloths, polished metal and glass.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isFlame } from './flames';
import { materialsOf, meshesOf } from './meshesOf';
import { pictureOn } from './modelPictures';
import { castAndCatchShadows } from './shadows';

/** what the meshes wear that are made of others, by how it looks: one for all models */
const looks = new Map<string, THREE.MeshStandardMaterial>();

/** what everything wears that looks like `material`, but for its colour; undefined if that is of a kind of its own */
function lookOf(material: THREE.Material): THREE.MeshStandardMaterial | undefined {
  if (Object.getPrototypeOf(material) !== THREE.MeshStandardMaterial.prototype || material.transparent) return undefined;
  const { map, roughness, metalness, alphaTest, side } = material as THREE.MeshStandardMaterial;
  const name = [map && (pictureOn(material) ?? map.uuid), roughness, metalness, alphaTest, side].join(' ');
  let look = looks.get(name);
  if (!look) {
    look = (material as THREE.MeshStandardMaterial).clone();
    look.color.set('#ffffff');
    look.vertexColors = true;
    looks.set(name, look);
  }
  return look;
}

/** `meshes`, all of them under `holder`, as one shape that is to lie where that does, with their colours on its corners.
 *  (What wears a picture is of the colour that this is printed on.) */
function inOne(meshes: readonly THREE.Mesh[], holder: THREE.Object3D, withPicture = false): THREE.BufferGeometry {
  const from = holder.matrixWorld.clone().invert(), tint = new THREE.Color();
  return mergeGeometries(meshes.map((mesh) => {
    const { geometry, matrixWorld } = mesh, wears = materialsOf(mesh) as THREE.MeshStandardMaterial[];
    const { attributes: { position, normal, uv, color: own }, groups } = geometry.index ? geometry.toNonIndexed() : geometry;
    const colours = new Float32Array(3 * position.count);
    // (a mesh with a list of materials wears one here and another there: its groups say where)
    for (const { start, count, materialIndex = 0 } of Array.isArray(mesh.material) ? groups : [{ start: 0, count: position.count }]) {
      const { color, vertexColors } = wears[materialIndex];
      for (let i = start; i < Math.min(start + count, position.count); i++) {
        if (vertexColors && own) tint.fromBufferAttribute(own as THREE.BufferAttribute, i).multiply(color); else tint.copy(color);
        tint.toArray(colours, 3 * i);
      }
    }
    const part = new THREE.BufferGeometry().setAttribute('position', position.clone()).setAttribute('normal', normal.clone());
    part.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    if (withPicture) part.setAttribute('uv', uv.clone());
    return part.applyMatrix4(new THREE.Matrix4().multiplyMatrices(from, matrixWorld));
  }));
}

/** Folds `model`, a copy that is nobody else's yet: what looks the same in it becomes one mesh. What moves on it by itself
 *  (movingParts.ts) keeps its own. */
export function fold<T extends THREE.Object3D>(model: T): T {
  model.updateWorldMatrix(true, true);
  const alike = new Map<THREE.Object3D, Map<THREE.MeshStandardMaterial, THREE.Mesh[]>>();
  for (const mesh of meshesOf(model)) {
    const look = lookOf(mesh.material as THREE.Material);
    if (!look) continue;
    let holder: THREE.Object3D = mesh.parent!;
    while (holder !== model && !holder.userData.moves) holder = holder.parent!;
    const its = alike.get(holder) ?? new Map<THREE.MeshStandardMaterial, THREE.Mesh[]>();
    alike.set(holder, its.set(look, [...(its.get(look) ?? []), mesh]));
  }
  for (const [holder, its] of alike) {
    for (const [look, meshes] of its) {
      const mesh = new THREE.Mesh(inOne(meshes, holder, !!look.map), look);
      castAndCatchShadows(mesh);
      for (const one of meshes) one.removeFromParent();
      holder.add(mesh);
    }
  }
  dropEmpty(model);
  return model;
}

/** takes away the groups under `from` that nothing is left in */
function dropEmpty(from: THREE.Object3D): void {
  for (const child of [...from.children]) {
    dropEmpty(child);
    if (!child.children.length && !(child as THREE.Mesh).isMesh) child.removeFromParent();
  }
}

/** All of `model` but its fire as one shape, in its own colours: what is to be seen through as a whole, as a piece is before
 *  it stands (components/build/Ghosts.tsx), where as many meshes as a model has would show one another; or a crowd from so far
 *  off that nobody can tell one's face (components/places/Chessmen.tsx). What is hidden in it is left out. */
export function shellOf(model: THREE.Object3D): THREE.BufferGeometry {
  model.updateWorldMatrix(true, true);
  const isHidden = (thing: THREE.Object3D): boolean => thing !== model && (!thing.visible || isHidden(thing.parent!));
  return inOne(meshesOf(model).filter((mesh) => !isFlame(mesh.material) && !isHidden(mesh)), model);
}
