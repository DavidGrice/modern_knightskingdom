import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { hasFile } from '@/testing/assets';
import { tall } from '@/testing/pieces';
import { NOSE, SADDLES } from '../horses';
import { meshesOf } from '../meshesOf';
import { UNIT } from '../scale';
import { loadObjMtl } from './load';
import { standUpright } from './standUpright';

type Spot = [x: number, y: number, z: number];
/** a brick of a model as its file has it: its heights grow downwards */
function brick(low: Spot, high: Spot) {
  const size = high.map((v, i) => v - low[i]) as Spot, middle = high.map((v, i) => (v + low[i]) / 2) as Spot;
  return new THREE.Mesh(new THREE.BoxGeometry(...size).translate(...middle));
}
const boxOf = (object: THREE.Object3D) => {
  object.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(object);
};
/** a box in units of the files, whatever scale it is drawn at */
const inUnits = ({ min, max }: THREE.Box3, unit = UNIT) => [min, max].map((v) => v.toArray().map((x) => +(x / unit).toFixed(6)));

describe('a model stood in the game', () => {
  /** a crate of 16 by 24 units and 10 high, somewhere in its file, and a lid to its left and before it */
  const crate = () => new THREE.Group().add(brick([100, -10, 40], [116, 0, 64]), brick([112, -12, 40], [116, -10, 46]));

  it('is life size, upright, on the ground, and over the middle of what it covers', () => {
    const model = crate(), stood = standUpright('crate', model);
    expect(inUnits(boxOf(stood))).toEqual([[-8, 0, -12], [8, 12, 12]]);
    // what is on top of it in the file is on top, its left side is its left side, and its front looks to +z
    expect(inUnits(boxOf(model.children[1]))).toEqual([[4, 10, 6], [8, 12, 12]]);
  });

  it('is as tall as a piece of the catalogue is said to be, and all of it larger or smaller with that', () => {
    expect(inUnits(boxOf(standUpright('crate', crate(), tall(3))), 3 / 12)).toEqual([[-8, 0, -12], [8, 12, 12]]);
  });

  it('stands there whether it is in the picture yet or not', () => {
    const stood = standUpright('crate', crate()), before = inUnits(boxOf(stood)), elsewhere = new THREE.Group();
    elsewhere.position.set(4, 5, 6);
    elsewhere.add(stood);
    expect(inUnits(boxOf(stood).translate(new THREE.Vector3(-4, -5, -6)))).toEqual(before);
  });
});

describe('a horse stood in the game', () => {
  it('has its saddle where it stands, not the middle between its nose and its tail', () => {
    for (const [name, [x, z]] of Object.entries(SADDLES)) {
      const saddle = brick([x - 4, -34, z - 5], [x + 4, -30, z + 5]);
      standUpright(name, new THREE.Group().add(saddle, brick([x - 3, -59, 0], [x + 3, 0, 72])));
      expect(inUnits(boxOf(saddle)), name).toEqual([[-4, 30, -5], [4, 34, 5]]);
    }
  });

  for (const name of Object.keys(SADDLES)) {
    it.skipIf(!hasFile(`/assets/props/objrig/${name}.obj`))(`has its hooves to both sides of its rider, and its nose ahead: ${name} (this machine only)`, async () => {
      const horse = standUpright(name, await loadObjMtl('/assets/props/objrig/', name)), hooves = new THREE.Box3();
      for (const box of meshesOf(horse).map(boxOf)) if (box.min.y < 0.01) hooves.union(box);
      expect(hooves.min.y).toBeCloseTo(0, 6);
      expect(hooves.min.x).toBeCloseTo(-hooves.max.x, 2);
      expect(boxOf(horse).max.z).toBeCloseTo(NOSE, 1);
    });
  }
});
