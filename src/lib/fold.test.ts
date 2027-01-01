// A model folded into as few meshes as it can do with, and one that is a single shape.
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** the number of a picture, as the original counts them, by its own name here */
vi.mock('./modelPictures', () => ({ pictureOn: ({ map }: THREE.MeshStandardMaterial) => (map?.name ? Number(map.name) : undefined) }));

import { FlameMaterial } from './flames';
import { fold, shellOf } from './fold';
import { meshesOf } from './meshesOf';
import { PolishedMaterial } from './polish';

const RED = '#ff0000', BLUE = '#0000ff', GREY = '#808080';
/** `kind` is whatever a material says besides its colour */
const plain = (color: string, kind: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, side: THREE.DoubleSide, ...kind });
const picture = (name: string) => Object.assign(new THREE.Texture(), { name });
/** a metre's cube, its middle at (x, y, z) */
const cube = (material: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
  mesh.position.set(x, y, z);
  return mesh;
};
const group = (...of: THREE.Object3D[]) => new THREE.Group().add(...of);

/** how many corners of a shape are of each colour, and the box they are in */
function coloursIn(geometry: THREE.BufferGeometry, lies = new THREE.Matrix4()): Record<string, { corners: number; box: number[] }> {
  const { position, color } = geometry.attributes, boxes: Record<string, THREE.Box3> = {}, corners: Record<string, number> = {};
  for (let i = 0; i < position.count; i++) {
    const name = `#${new THREE.Color().fromBufferAttribute(color as THREE.BufferAttribute, i).getHexString()}`;
    (boxes[name] ??= new THREE.Box3()).expandByPoint(new THREE.Vector3().fromBufferAttribute(position as THREE.BufferAttribute, i).applyMatrix4(lies));
    corners[name] = (corners[name] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(boxes).map(([name, { min, max }]) => [name, { corners: corners[name], box: [...min, ...max].map((v) => Math.round(v * 1e4) / 1e4 + 0) }]));
}
const wears = (model: THREE.Object3D) => meshesOf(model).map(({ material }) => material as THREE.MeshStandardMaterial);
afterEach(() => { vi.restoreAllMocks(); });

describe('a folded model', () => {
  it('has one mesh of all that is plain, whatever its colour, and everything in that is where it was', () => {
    const inside = group(cube(plain(BLUE), 0, 5, 0));
    inside.position.set(10, 0, 0);
    inside.rotation.y = Math.PI / 2;
    inside.children[0].scale.set(1, 1, 3);
    const model = fold(group(cube(plain(RED), 0, 0.5, 0), inside, cube(plain(RED), 2, 0.5, 0)));
    const [mesh, ...more] = meshesOf(model);
    expect(more).toEqual([]);
    // 36 corners a cube (they are no longer shared); the long one lies along x, once it is turned
    expect(coloursIn(mesh.geometry)).toEqual({ [RED]: { corners: 72, box: [-0.5, 0, -0.5, 2.5, 1, 0.5] }, [BLUE]: { corners: 36, box: [8.5, 4.5, -0.5, 11.5, 5.5, 0.5] } });
    expect(model.children).toEqual([mesh]); // (nothing is left of the group that the blue one was in)
    expect([mesh.castShadow, mesh.receiveShadow]).toEqual([true, true]);
  });

  it('is lit as it was: which way its faces look is turned with them', () => {
    const turned = cube(plain(RED));
    turned.rotation.set(0.3, 0.8, 0);
    turned.scale.set(1, 1, 3);
    turned.updateMatrixWorld(true);
    const [mesh] = meshesOf(fold(group(turned))), { position, normal } = mesh.geometry.attributes;
    const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position as THREE.BufferAttribute, i);
    for (let i = 0; i < position.count; i += 3) {
      const face = new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2)).getNormal(new THREE.Vector3());
      expect(new THREE.Vector3().fromBufferAttribute(normal as THREE.BufferAttribute, i).angleTo(face)).toBeLessThan(1e-3);
    }
  });

  it("keeps the colours that are on a model's corners already, as that is painted", () => {
    // (the brick's top has its colour on its corners, lib/brickTops.ts: here all of it has, red, on a material half as bright)
    const brick = cube(plain('#ffffff', { vertexColors: true }));
    brick.geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array(24).fill([0.5, 0, 0]).flat(), 3));
    (brick.material as THREE.MeshStandardMaterial).color.setRGB(0.5, 1, 1);
    const [mesh] = meshesOf(fold(group(brick)));
    expect([...mesh.geometry.attributes.color.array.slice(0, 3)]).toEqual([0.25, 0, 0]);
    // ...and does not go by them where the material does not
    const painted = cube(plain(BLUE));
    painted.geometry.setAttribute('color', brick.geometry.getAttribute('color'));
    expect(Object.keys(coloursIn(meshesOf(fold(group(painted)))[0].geometry))).toEqual([BLUE]);
  });

  it('has another mesh for each picture, with what that lies on, and for whatever is drawn in another way', () => {
    const model = fold(group(
      cube(plain(RED)), cube(plain(GREY, { map: picture('5') })), cube(plain(BLUE, { map: picture('5') })), cube(plain(RED, { map: picture('7') })),
      cube(plain(RED, { map: picture('9'), alphaTest: 0.5 })), cube(plain(RED, { roughness: 1 })), cube(plain(BLUE)),
      cube(plain(RED, { side: THREE.FrontSide })),
    ));
    const [bare, five, seven, nine, dull, outside] = meshesOf(model), its = wears(model);
    expect(its.map((m) => [m.map?.name ?? null, m.alphaTest, m.roughness, m.side === THREE.DoubleSide])).toEqual([
      [null, 0, 0.45, true], ['5', 0, 0.45, true], ['7', 0, 0.45, true], ['9', 0.5, 0.45, true], [null, 0, 1, true], [null, 0, 0.45, false],
    ]);
    expect([bare, five, seven, nine, dull, outside].map((mesh) => Object.keys(coloursIn(mesh.geometry)))).toEqual([[RED, BLUE], [GREY, BLUE], [RED], [RED], [RED], [RED]]);
    // where on the picture each corner is; and what wears none needs nothing of the kind
    expect(five.geometry.attributes.uv.count).toBe(72);
    expect(bare.geometry.attributes.uv).toBeUndefined();
    // the colour is on the corners now, and not on the material once more
    expect(its.every((m) => m.vertexColors && m.color.getHexString() === 'ffffff')).toBe(true);
  });

  it('wears the same as every other model that looks so: the same picture too, though each file brings its own copy of that', () => {
    const [first, other] = [0, 1].map(() => wears(fold(group(cube(plain(RED)), cube(plain(RED, { map: picture('5') }))))));
    expect(other[0]).toBe(first[0]);
    expect(other[1]).toBe(first[1]);
    // a picture that has no number is nobody else's
    const [mine, theirs] = [0, 1].map(() => wears(fold(group(cube(plain(RED, { map: new THREE.Texture() })))))[0]);
    expect(mine).not.toBe(theirs);
  });

  it('leaves the materials and the shapes of the model it is a copy of as they were', () => {
    const material = plain(RED), model = group(cube(material)), { geometry } = model.children[0] as THREE.Mesh;
    const before = geometry.attributes.position.array.slice();
    fold(model.clone(true));
    expect([material.vertexColors, material.color.getHexString()]).toEqual([false, 'ff0000']);
    expect(geometry.attributes.position.array).toEqual(before);
    expect(Object.keys(geometry.attributes)).toEqual(['position', 'normal', 'uv']);
  });

  it('leaves what moves on it by itself, and all that goes with that, where it is on its axis', () => {
    const arm = group(cube(plain(RED), 0, 1, 0), group(cube(plain(BLUE), 0, 2, 0))), stone = group(cube(plain(GREY), 0, 1, 0));
    arm.position.set(3, 1, 0);
    arm.rotation.z = Math.PI / 2;
    stone.position.set(0, 3, 0);
    arm.name = 'arm'; stone.name = 'stone';
    arm.userData.moves = stone.userData.moves = true;
    const model = fold(group(cube(plain(RED)), arm.add(stone), cube(plain(BLUE))));
    expect(meshesOf(model)).toHaveLength(3);
    const [frame] = model.children.filter((thing) => (thing as THREE.Mesh).isMesh);
    expect(Object.keys(coloursIn((frame as THREE.Mesh).geometry))).toEqual([RED, BLUE]);
    // on the arm, as it hangs there
    expect([arm.parent, stone.parent, arm.position.toArray(), stone.position.toArray()]).toEqual([model, arm, [3, 1, 0], [0, 3, 0]]);
    const [ofArm] = arm.children.filter((thing) => (thing as THREE.Mesh).isMesh) as THREE.Mesh[], [ofStone] = stone.children as THREE.Mesh[];
    expect(coloursIn(ofArm.geometry)).toEqual({ [RED]: { corners: 36, box: [-0.5, 0.5, -0.5, 0.5, 1.5, 0.5] }, [BLUE]: { corners: 36, box: [-0.5, 1.5, -0.5, 0.5, 2.5, 0.5] } });
    // and in the world, as far up along the arm as that leans over to its side
    ofStone.updateWorldMatrix(true, false);
    expect(coloursIn(ofStone.geometry, ofStone.matrixWorld)).toEqual({ [GREY]: { corners: 36, box: [-1.5, 0.5, -0.5, -0.5, 1.5, 0.5] } });
  });

  it('leaves fire, polished metal and glass to themselves, and takes away the groups that nothing is left in', () => {
    const flame = cube(new FlameMaterial(new THREE.Texture())), gold = cube(new PolishedMaterial(new THREE.Color(RED))), glass = cube(plain(RED, { transparent: true, opacity: 0.4 }));
    const model = fold(group(group(group(cube(plain(RED)))), group(flame), gold, glass, cube(plain(BLUE))));
    expect(meshesOf(model)).toEqual(expect.arrayContaining([flame, gold, glass]));
    expect(meshesOf(model)).toHaveLength(4);
    expect(model.children).toHaveLength(4); // (the three groups about the red cube are gone, and the flame's is not)
    expect(model.children[0].children).toEqual([flame]);
  });
});

describe('a model as one shape', () => {
  it('has all of it in its colours, as it stands, but for its fire', () => {
    const model = group(cube(plain(RED), 0, 1, 0), group(cube(plain(BLUE, { map: picture('5') }), 4, 0, 0)), cube(new FlameMaterial(new THREE.Texture()), 9, 9, 9));
    model.children[1].position.set(0, 2, 0);
    model.position.set(100, 0, 0); // (wherever that is)
    const shell = shellOf(model);
    expect(coloursIn(shell)).toEqual({ [RED]: { corners: 36, box: [-0.5, 0.5, -0.5, 0.5, 1.5, 0.5] }, [BLUE]: { corners: 36, box: [3.5, 1.5, -0.5, 4.5, 2.5, 0.5] } });
    expect(Object.keys(shell.attributes)).toEqual(['position', 'normal', 'color']);
    expect(meshesOf(model)).toHaveLength(3); // (the model itself is as it was)
  });

  it('is `painted` in the colors of its pictures, triangle by triangle, and white where a picture is not there yet', () => {
    // (a picture that is red above and blue below)
    const data = new Uint8ClampedArray(4 * 16 * 16).map((_, i) => [i < 512 ? 255 : 0, 0, i < 512 ? 0 : 255, 255][i % 4]), draw = { drawImage: () => {}, getImageData: () => ({ data }) };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => draw }) });
    try {
      const map = new THREE.Texture(), geometry = new THREE.PlaneGeometry(1, 1, 1, 2), held = group(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map })));
      expect(Object.keys(coloursIn(shellOf(held, true)))).toEqual(['#ffffff']);
      map.image = { width: 64, height: 64 } as never;
      const colours = coloursIn(shellOf(held, true));
      expect(Object.keys(colours).sort()).toEqual(['#0000ff', '#ff0000']);
      expect(colours['#ff0000'].box[1]).toBe(0); // (the upper half)
      expect(Object.keys(coloursIn(shellOf(held)))).toEqual(['#ffffff']);
      // (and one that is of nothing but numbers: two by two, and red below)
      (held.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.map = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 255]), 2, 2);
      expect(coloursIn(shellOf(held, true))['#ff0000'].box[4]).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });

  it('has each part of a mesh with a list of materials in that one\'s color, and nothing that is hidden', () => {
    const two = new THREE.Mesh(new THREE.BoxGeometry(), [plain(RED), plain(BLUE)]), hidden = group(cube(plain(RED), 9, 9, 9));
    two.geometry.clearGroups();
    two.geometry.addGroup(0, 6, 1);
    two.geometry.addGroup(6, 30, 0);
    hidden.visible = false;
    const colours = coloursIn(shellOf(group(two, hidden)));
    expect(colours[BLUE].corners).toBe(6);
    expect(colours[RED]).toEqual({ corners: 30, box: [-0.5, -0.5, -0.5, 0.5, 0.5, 0.5] });
  });
});
