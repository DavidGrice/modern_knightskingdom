// What there is in place of a model whose file is missing or broken: nothing that one could see, and yet all that is asked of
// a model. So the one thing is not there, and everything round it is.
//
// It is a model like any other to whoever stands it up, folds it or moves what is on it: it has a mesh, though with a single
// triangle that is no larger than a point, and each of its moving parts (movingParts.ts) is a group by its usual name, where
// the model has it.
import * as THREE from 'three';
import { called, movingPartsOf, type MovingPart } from './movingParts';

/** a mesh that is there and shows nothing */
function speck(): THREE.Mesh {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
  return new THREE.Mesh(shape, new THREE.MeshStandardMaterial());
}

/** in place of the model called `name` */
export function standIn(name: string): THREE.Group {
  const model = new THREE.Group().add(speck());
  model.userData.standIn = true;
  const putOn = (part: MovingPart, holder: THREE.Object3D, from: THREE.Vector3): void => {
    const group = new THREE.Group().add(speck()), about = new THREE.Vector3().fromArray(part.about);
    group.name = called(part);
    group.userData.moves = true;
    group.position.subVectors(about, from);
    holder.add(group);
    for (const carried of part.carries ?? []) putOn(carried, group, about);
  };
  for (const part of movingPartsOf(name)?.moves ?? []) putOn(part, model, new THREE.Vector3());
  return model;
}
