import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cutOut, cutToShape, keyOutCardBackground } from './cardCutout';

const WHITE = [255, 255, 255], RED = [255, 0, 0], GREEN = [20, 120, 30], DARK = [10, 60, 20];

/** a w×h RGBA image: `key` everywhere, with `paint` laid over it ([x, y, colour] per pixel) */
function card(w: number, h: number, key: number[], paint: [number, number, number[]][] = []): Uint8Array {
  const px = new Uint8Array(w * h * 4);
  for (let k = 0; k < px.length; k += 4) px.set([...key, 255], k);
  for (const [x, y, c] of paint) px.set([...c, 255], (y * w + x) * 4);
  return px;
}
const at = (px: Uint8Array, w: number, x: number, y: number) => [...px.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];

describe('keyOutCardBackground', () => {
  it('cuts a white card out round its tree, and only there', () => {
    // a 4×4 card, the tree a 2×2 block in the middle
    const px = card(4, 4, WHITE, [[1, 1, GREEN], [2, 1, GREEN], [1, 2, GREEN], [2, 2, GREEN]]);
    expect(keyOutCardBackground(px)).toBe(12);
    expect(at(px, 4, 0, 0)[3]).toBe(0);
    expect(at(px, 4, 3, 3)[3]).toBe(0);
    expect(at(px, 4, 1, 1)).toEqual([...GREEN, 255]);
  });

  it('keys whatever colour the corner is: a red card keeps its white and green, and a gap inside the tree is cut too', () => {
    // the red that shows between a conifer's tiers is the same key, away from the border
    const px = card(5, 5, RED, [[1, 1, GREEN], [2, 1, WHITE], [3, 1, GREEN], [1, 3, GREEN], [3, 3, GREEN]]);
    const cut = keyOutCardBackground(px);
    expect(cut).toBe(25 - 5);
    expect(at(px, 5, 2, 2)[3]).toBe(0); // the gap in the middle
    expect(at(px, 5, 2, 1)).toEqual([...WHITE, 255]); // white is not the key here
  });

  it('fills what it cuts with the mean colour kept, so filtering at the edge does not fringe it with the key', () => {
    const px = card(4, 1, WHITE, [[1, 0, GREEN], [2, 0, DARK]]);
    keyOutCardBackground(px);
    const mean = [15, 90, 25];
    expect(at(px, 4, 0, 0)).toEqual([...mean, 0]);
    expect(at(px, 4, 3, 0)).toEqual([...mean, 0]);
  });

  it('leaves the shadows in a tree on a dark ground alone, close as they come to it', () => {
    const [night, shadow] = [[9, 7, 9], [10, 8, 9]];
    const px = card(4, 1, night, [[1, 0, shadow], [2, 0, GREEN]]);
    expect(keyOutCardBackground(px)).toBe(2);
    expect(at(px, 4, 1, 0)).toEqual([...shadow, 255]);
  });
});

describe('cutOut', () => {
  it('is a cut-out copy of the card, set up the way the card was', () => {
    // as the GLTF loader leaves one: opaque, flipY off, sRGB
    const map = new THREE.DataTexture(card(4, 4, WHITE, [[1, 1, GREEN], [2, 2, GREEN]]), 4, 4);
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    const cut = cutOut(map);
    expect(cut).not.toBe(map);
    expect(cut.isDataTexture).toBe(true);
    expect([cut.flipY, cut.colorSpace, cut.wrapS, cut.minFilter, cut.generateMipmaps])
      .toEqual([false, THREE.SRGBColorSpace, THREE.RepeatWrapping, THREE.LinearMipmapLinearFilter, true]);
    const data = cut.image.data as Uint8Array;
    expect([cut.image.width, cut.image.height]).toEqual([4, 4]);
    expect(at(data, 4, 0, 0)[3]).toBe(0);
    expect(at(data, 4, 1, 1)).toEqual([...GREEN, 255]);
    // the original pixels are left alone
    expect(at(map.image.data as Uint8Array, 4, 0, 0)).toEqual([...WHITE, 255]);
  });
});

describe('cutToShape', () => {
  /** what wears a red spot on black, by the name that the original's number for its picture gives it */
  const wearing = (name: string, x = 1) => cutToShape(new THREE.MeshStandardMaterial({ name, map: new THREE.DataTexture(card(3, 1, [0, 0, 0], [[x, 0, RED]]), 3, 1) }));
  const seen = ({ map }: THREE.MeshStandardMaterial) => [0, 1, 2].map((x) => at(map!.image.data, 3, x, 0)[3]);

  it("cuts the lion's banner and the bull's flag to the shape that is drawn on them", () => {
    for (const material of [wearing('tex085_s50t0'), wearing('tex091')]) {
      expect(seen(material)).toEqual([0, 255, 0]);
      expect(material).toMatchObject({ alphaTest: 0.5, transparent: false });
      expect(material.color.getHexString()).toBe('ffffff');
    }
  });

  it('cuts bushes, lattices and bats to theirs, in the colour of the bricks they are printed on', () => {
    expect(['tex264', 'tex161', 'tex009_s50t0'].map((name) => wearing(name).color.getHexString())).toEqual(['006c13', '101010', '101010']);
    // whatever is in the corner: a lattice has a bar there
    expect(seen(wearing('tex161', 0))).toEqual([255, 0, 0]);
  });

  it('leaves every other picture whole, whatever it has at its edge, and what has none as it is', () => {
    for (const material of [wearing('tex084_s50t0'), wearing('')]) {
      expect(seen(material)).toEqual([255, 255, 255]);
      expect(material.alphaTest).toBe(0);
    }
    const plain = new THREE.MeshStandardMaterial({ name: 'tex091' });
    expect(cutToShape(plain)).toBe(plain);
    expect([plain.map, plain.alphaTest]).toEqual([null, 0]);
  });
});
