// The open country as it is drawn: made bit by bit, the nearest first and the finest there, and in the same place as people stand on it.
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countryY } from '@/game/realm/country';
import { levelFor, Made } from './Country';

vi.mock('@/game/models', async () => (await import('@/testing/models')).models);

let made: Made;
afterEach(() => made.dispose());
const grounds = () => (made.group.children as THREE.Mesh[]).filter((mesh) => !!mesh.geometry.getAttribute('soil'));
const down = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0)).intersectObjects(grounds(), false).map(({ point }) => point.y);

describe('what is made of it', () => {
  it('is the ground by the player before all else, a little in every picture', () => {
    made = new Made(new THREE.MeshBasicMaterial());
    expect(made.follow(330, 20, 0)).toBe(true);
    made.group.updateMatrixWorld(true);
    expect(grounds()).toHaveLength(1);
    const [y, ...more] = down(331.3, 21.9);
    expect([y, more]).toEqual([expect.closeTo(countryY(331.3, 21.9), 1), []]);
  });

  it('is all of it in the end, each spot once, and then there is nothing left to do', () => {
    made = new Made(new THREE.MeshBasicMaterial());
    for (let n = 0; made.follow(330, 20, 400); n++) expect(n).toBeLessThan(200);
    made.group.updateMatrixWorld(true);
    for (const [x, z] of [[331.3, 21.9], [-700.7, -60.4], [241.3, 501.9], [-1100.7, 60.4]]) expect(down(x, z), `${x}, ${z}`).toEqual([expect.closeTo(countryY(x, z), 0)]);
    const all = made.group.children.length;
    // whoever goes on has the ground finer there, in the same meshes
    for (let n = 0; made.follow(-700, -60, 400); n++) expect(n).toBeLessThan(100);
    expect(made.group.children.length).toBe(all);
    expect(down(-700.7, -60.4)).toEqual([expect.closeTo(countryY(-700.7, -60.4), 1)]);
  }, 60_000);
});

it('is finer the nearer one is, and stays so for a while for whoever goes to and fro', () => {
  made = new Made(new THREE.MeshBasicMaterial());
  expect([levelFor(0, -1), levelFor(300, -1), levelFor(2000, -1)]).toEqual([0, 1, 2]);
  expect([levelFor(170, 0), levelFor(170, 1), levelFor(200, 0), levelFor(100, 2)]).toEqual([0, 1, 1, 0]);
});
