import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { hasGlb, loadGlb } from '@/testing/glb';
import { colourTops } from './brickTops';
import { materialsOf, meshesOf } from './meshesOf';
import { pictureName, pictureOn } from './modelPictures';

// The bricks here lie as the original's do in their files: heights grow downwards, eight units are a stud.
type Corner = [x: number, y: number, z: number];
const RED = 0xb80000, GREEN = 0x006c13, BLACK = 0x101010, WHITE = 0xffffff;

/** a mesh of flat faces, each a fan of triangles from its first corner, in one material */
function faces(material: THREE.Material, ...loops: Corner[][]): THREE.Mesh {
  const corners = loops.flatMap((loop) => loop.slice(2).flatMap((c, i) => [loop[0], loop[i + 1], c])).flat();
  return new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)), material);
}
const plain = (colour: number) => new THREE.MeshStandardMaterial({ color: colour });
const picture = (number: number) => new THREE.MeshStandardMaterial({ name: pictureName(number), map: new THREE.Texture() });

const flat = (x0: number, x1: number, y: number, z0: number, z1: number): Corner[] => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
/** the four sides of a brick from `x0` to `x1` and from `z0` to `z1`, as high as from `foot` to `top` */
const sides = (x0: number, x1: number, top: number, foot: number, z0: number, z1: number): Corner[][] => [
  [[x0, top, z0], [x1, top, z0], [x1, foot, z0], [x0, foot, z0]], [[x0, top, z1], [x1, top, z1], [x1, foot, z1], [x0, foot, z1]],
  [[x0, top, z0], [x0, top, z1], [x0, foot, z1], [x0, foot, z0]], [[x1, top, z0], [x1, top, z1], [x1, foot, z1], [x1, foot, z0]],
];
/** the colour of each triangle of `mesh`, which has one for each of its corners */
const coloursOf = ({ geometry }: THREE.Mesh): number[] => {
  const colours = geometry.getAttribute('color'), hex = (i: number) => new THREE.Color().fromBufferAttribute(colours, i).getHex();
  return Array.from({ length: colours.count / 3 }, (_, t) => {
    const of = new Set([0, 1, 2].map((k) => hex(3 * t + k)));
    expect(of.size).toBe(1);
    return [...of][0];
  });
};

describe('colourTops', () => {
  it("gives the top of a brick the colour of the brick's sides, and its underside that of the rim round it", () => {
    const studs = faces(picture(1), flat(0, 32, -9.6, 0, 16)), tubes = faces(picture(3), flat(1.6, 30.4, 0, 1.6, 14.4));
    const rim: Corner[][] = [
      [[0, 0, 0], [32, 0, 0], [30.4, 0, 1.6], [1.6, 0, 1.6]], [[0, 0, 16], [32, 0, 16], [30.4, 0, 14.4], [1.6, 0, 14.4]],
      [[0, 0, 0], [0, 0, 16], [1.6, 0, 14.4], [1.6, 0, 1.6]], [[32, 0, 0], [32, 0, 16], [30.4, 0, 14.4], [30.4, 0, 1.6]],
    ];
    const body = faces(plain(GREEN), ...sides(0, 32, -9.6, 0, 0, 16), ...rim);
    colourTops([body, studs, tubes]);
    expect([coloursOf(studs), coloursOf(tubes)]).toEqual([[GREEN, GREEN], [GREEN, GREEN]]);
    for (const mesh of [studs, tubes]) expect(mesh.material).toMatchObject({ vertexColors: true });
    // the sides are as they were
    expect(body.material).toMatchObject({ vertexColors: false });
    expect(body.geometry.getAttribute('color')).toBeUndefined();
  });

  it('gives each of two bricks its own, though they wear the same picture', () => {
    const studs = faces(picture(1), flat(0, 16, -9.6, 0, 16), flat(40, 56, -9.6, 0, 16));
    colourTops([studs, faces(plain(RED), ...sides(0, 16, -9.6, 0, 0, 16)), faces(plain(BLACK), ...sides(40, 56, -9.6, 0, 0, 16))]);
    expect(coloursOf(studs)).toEqual([RED, RED, BLACK, BLACK]);
  });

  it('asks the brick a top is on, not the one that stands on it', () => {
    // a green plate, of which one side is to be seen, and a black brick just as large on it
    const studs = faces(picture(1), flat(0, 32, -3.2, 0, 32));
    colourTops([studs, faces(plain(BLACK), ...sides(0, 32, -12.8, -3.2, 0, 32)), faces(plain(GREEN), sides(0, 32, -3.2, 0, 0, 32)[0])]);
    expect(coloursOf(studs)).toEqual([GREEN, GREEN]);
    // and an underside asks the brick over it, not the one it stands on
    const tubes = faces(picture(4), flat(0, 32, -3.2, 0, 32));
    colourTops([tubes, faces(plain(BLACK), sides(0, 32, -12.8, -3.2, 0, 32)[0]), faces(plain(GREEN), ...sides(0, 32, -3.2, 0, 0, 32))]);
    expect(coloursOf(tubes)).toEqual([BLACK, BLACK]);
  });

  it('asks all of the faces round a top that slants', () => {
    const slope: Corner[] = [[0, -9.6, 0], [16, -9.6, 0], [16, 0, 16], [0, 0, 16]];
    const studs = faces(picture(2), slope);
    colourTops([studs, faces(plain(RED), [slope[1], slope[2], [16, 0, 0]], [slope[3], slope[0], [0, 0, 0]]), faces(plain(BLACK), [slope[0], slope[1], [16, 0, 0], [0, 0, 0]])]);
    expect(coloursOf(studs)).toEqual([RED, RED]);
  });

  it('takes the colour of the nearest plain face where none touches it, if there is one within two studs', () => {
    // the logo of a stud, a little over a brick, and one far from anything
    const logos = faces(picture(5), flat(2, 6, -11.2, 2, 6), flat(102, 106, -11.2, 2, 6));
    colourTops([logos, faces(plain(RED), ...sides(0, 8, -9.6, 0, 0, 8)), faces(plain(BLACK), ...sides(16, 24, -9.6, 0, 0, 8))]);
    expect(coloursOf(logos)).toEqual([RED, RED, WHITE, WHITE]);
  });

  it('knows the triangles that wear the picture, in a part whose materials are a list', () => {
    const part = faces(plain(RED), ...sides(0, 16, -9.6, 0, 0, 16), flat(0, 16, -9.6, 0, 16));
    part.material = [part.material as THREE.Material, picture(1)];
    part.geometry.addGroup(0, 24, 0);
    part.geometry.addGroup(24, 6, 1);
    colourTops([part]);
    expect(coloursOf(part)).toEqual([...Array(8).fill(WHITE), RED, RED]);
    expect((part.material as THREE.Material[]).map((m) => m.vertexColors)).toEqual([false, true]);
  });

  it('leaves other pictures alone, and a mesh whose triangles share their corners', () => {
    const banner = faces(picture(80), flat(0, 16, -9.6, 0, 16)), shared = faces(picture(1), flat(0, 16, -9.6, 0, 16));
    shared.geometry.setIndex([0, 1, 2, 0, 2, 5]);
    colourTops([banner, shared, faces(plain(RED), ...sides(0, 16, -9.6, 0, 0, 16))]);
    for (const { geometry, material } of [banner, shared]) {
      expect(geometry.getAttribute('color')).toBeUndefined();
      expect(material).toMatchObject({ vertexColors: false });
    }
  });

  // Cedric's battering tower, which the game has both ways: as an OBJ, brick by brick, and as a .glb, all bricks in one.
  // Asked by itself a brick's top has only that brick to ask.
  const [glb, obj] = ['/assets/props/lab/oc6096-1.glb', 'public/assets/props/objrig/oc6096-1'];
  it.skipIf(!hasGlb(glb) || !existsSync(`${obj}.obj`))('gives the bricks of a whole model what each would have by itself (this machine only)', async () => {
    vi.stubGlobal('document', { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) }); // its pictures' files
    const materials = new MTLLoader().parse(readFileSync(`${obj}.mtl`, 'utf8'), '');
    materials.preload();
    vi.unstubAllGlobals();
    // the numbers of the file, which the .glb has as they are
    for (const material of Object.values(materials.materials)) (material as THREE.MeshPhongMaterial).color.convertLinearToSRGB();
    const apart = new OBJLoader().setMaterials(materials).parse(readFileSync(`${obj}.obj`, 'utf8'));
    for (const mesh of meshesOf(apart)) colourTops([mesh]);

    /** the colour of each triangle of `root` that wears a stud's picture, by where it is */
    const tops = (root: THREE.Object3D): Map<string, string> => new Map(meshesOf(root).flatMap((mesh) => {
      const { position, color } = mesh.geometry.attributes;
      const groups = Array.isArray(mesh.material) ? mesh.geometry.groups : [{ start: 0, count: position.count, materialIndex: 0 }];
      return groups.filter((g) => (pictureOn(materialsOf(mesh)[g.materialIndex ?? 0]) ?? 99) <= 5).flatMap(({ start, count }) => Array.from({ length: count / 3 }, (_, t) => {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, start + 3 * t + k).toArray().join(' '));
        return [`${a}, ${b}, ${c}`, new THREE.Color().fromBufferAttribute(color, start + 3 * t).getHexString()] as const;
      }));
    }));
    const byItself = tops(apart), inOne = tops(await loadGlb(glb));
    expect(inOne.size).toBeGreaterThan(500);
    const wrong = [...inOne].filter(([at, colour]) => byItself.get(at) !== colour);
    expect(wrong.length).toBeLessThan(inOne.size / 100);
  });
});
