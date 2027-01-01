import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hasFile } from '@/testing/assets';
import { pictureIn, pictureName, pictureOn } from './modelPictures';

describe('pictureOn', () => {
  const on = (name: string) => pictureOn(new THREE.MeshBasicMaterial({ name }));
  it("reads the number out of a material's name, as the original's files write it", () => {
    expect(['tex001_s50t0', 'tex010_s100t30', 'tex108', 'pal021_s50t0', 'glit030_s50t0', ''].map(on)).toEqual([1, 10, 108, null, null, null]);
  });
  it('and as the materials of the other files are named', () => {
    expect([1, 10, 108].map((n) => on(pictureName(n)))).toEqual([1, 10, 108]);
  });
});

describe('pictureIn', () => {
  it('has no number for what is no picture of the original', () => {
    expect([pictureIn(new ArrayBuffer(0)), pictureIn(new ArrayBuffer(15)), pictureIn(new ArrayBuffer(400))]).toEqual([undefined, undefined, undefined]);
  });

  it.each([
    ['the studs and the torches of a gatehouse', '/assets/props/buildings/oc6098-5.glb', [1, 10]],
    ["the lion's banner over a gate", '/assets/props/buildings/oc6098b2.glb', [1, 85]],
    ['the lion on a tower, and on the banner within the keep', '/assets/props/buildings/oc6098-3.glb', [1, 80]],
    ['the war banner and the one over the gate', '/assets/props/buildings/oc6098-2.glb', [1, 81, 85]],
    ["the bull's flag on a ram", '/assets/props/lab/oc6096-1.glb', [1, 91]],
    ['the lattice of a jail', '/assets/props/buildings/oc6094-2.glb', [1, 161]],
    ['a bush', '/assets/props/scenery/l606400.glb', [264]],
    ['what the figures at the first challenge ground wear for faces (lib/faces.ts)', '/assets/worlds/challenge-1.glb', [13, 16, 23, 27]],
  ])("knows them in the game's own files, by nothing but their data (this machine only): %s", (_, model, pictures) => {
    if (!hasFile(model)) return;
    const file = readFileSync(`public${model}`), json = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
    const binary = file.subarray(20 + file.readUInt32LE(12) + 8);
    const numbers = json.images.map(({ bufferView }: { bufferView: number }) => {
      const { byteOffset = 0, byteLength } = json.bufferViews[bufferView];
      return pictureIn(new Uint8Array(binary.subarray(byteOffset, byteOffset + byteLength)).buffer);
    });
    expect(numbers).toEqual(expect.arrayContaining(pictures));
  });
});
