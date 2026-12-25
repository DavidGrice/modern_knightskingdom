// A model painted in another colour: on materials of its own, which all that is painted the same shares.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { materialsOf, meshesOf } from './meshesOf';
import { painted } from './paint';

const GREEN = new THREE.Color('#00ff00');
const plain = (color: string) => new THREE.MeshStandardMaterial({ color, vertexColors: true }); // (as a brick with studs has it)
const colours = (model: THREE.Object3D) => meshesOf(model).map((mesh) => materialsOf(mesh).map((m) => (m as THREE.MeshStandardMaterial).color.getHexString()));
/** a door: its frame is of one material, and its leaf, further in, of two */
const door = () => new THREE.Group().add(
  new THREE.Mesh(new THREE.BoxGeometry(), plain('#ff0000')),
  new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), [plain('#ff0000'), plain('#0000ff')])),
);

describe('a model that is painted', () => {
  it('is of that colour all over, its studs too, and looks otherwise as it did', () => {
    const model = door(), mine = painted(model.clone(true), GREEN);
    expect(colours(mine)).toEqual([['00ff00'], ['00ff00', '00ff00']]);
    expect(meshesOf(mine).flatMap(materialsOf).some(({ vertexColors }) => vertexColors)).toBe(false);
    meshesOf(mine).forEach((mesh, i) => expect(mesh.geometry).toBe(meshesOf(model)[i].geometry));
  });

  it('leaves every other copy of it in the colours it had', () => {
    const model = door(), other = model.clone(true);
    painted(model.clone(true), GREEN);
    for (const its of [model, other]) {
      expect(colours(its)).toEqual([['ff0000'], ['ff0000', '0000ff']]);
      expect(meshesOf(its).flatMap(materialsOf).every(({ vertexColors }) => vertexColors)).toBe(true);
    }
  });

  it('wears the same materials as the next one painted so, and others in another colour', () => {
    const model = door(), wears = (colour: THREE.Color) => meshesOf(painted(model.clone(true), colour)).flatMap(materialsOf);
    const first = wears(GREEN), blue = wears(new THREE.Color('#0000ff'));
    wears(GREEN).forEach((material, i) => expect(material).toBe(first[i]));
    blue.forEach((material, i) => expect(material).not.toBe(first[i]));
  });
});
