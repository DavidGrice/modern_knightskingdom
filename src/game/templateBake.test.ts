import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { hasGlb, loadGlb } from '@/testing/glb';
import { BAKED_CARDS, BAKED_FIGURES } from './data/bakes';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { indexGround } from './groundIndex';
import { meadowBake, visitedBake } from './templateBake';

type Point = [x: number, y: number, z: number];

/** a mesh of triangles, three corners each */
function meshOf(corners: Point[]): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
}
/** the two triangles of a four-sided panel, corners given in order round it */
const panel = (a: Point, b: Point, c: Point, d: Point): Point[] => [a, b, c, a, c, d];

/** A bake as it is loaded, one mesh to a material: `meshes` by their place in the file, the first of them a level ground
 *  400 by 400 round (1000, 2000), 50 up in the file, and the rest specks on it. Each has a print of its own, white but for
 *  one green dot. */
function bake(count: number, meshes: Record<number, THREE.Mesh> = {}): THREE.Group {
  const [x, y, z] = [1000, 50, 2000];
  const ground = meshOf(panel([x - 200, y, z - 200], [x + 200, y, z - 200], [x + 200, y, z + 200], [x - 200, y, z + 200]));
  const speck = () => meshOf([[x, y, z], [x + 1, y, z], [x, y, z + 1]]);
  const root = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const mesh = meshes[i] ?? (i === 0 ? ground : speck());
    const dots = new Uint8Array(16).fill(255);
    dots.set([20, 120, 30, 255], 4);
    (mesh.material as THREE.MeshStandardMaterial).map = new THREE.DataTexture(dots, 2, 2);
    mesh.name = `mesh_0_${i}`;
    root.add(mesh);
  }
  return root;
}
const HERE = { id: 'template-02', worldScale: 0.5 }; // whose cards are its meshes 40 and 41
/** a place's bake as one sees it there, its land and its trees */
function visited(scene: THREE.Object3D, dest: { id: string; worldScale?: number }): THREE.Group {
  const { land, trees } = visitedBake(scene, dest);
  return new THREE.Group().add(land, trees);
}

/** every corner the mesh `name` is drawn at, in the world */
function drawn(root: THREE.Object3D, name: string): Point[] {
  root.updateMatrixWorld(true);
  const mesh = root.getObjectByName(name) as THREE.Mesh, { index, attributes: { position } } = mesh.geometry;
  return Array.from({ length: index?.count ?? position.count }, (_, k) =>
    new THREE.Vector3().fromBufferAttribute(position, index?.getX(k) ?? k).applyMatrix4(mesh.matrixWorld).toArray());
}

describe('visitedBake', () => {
  it('lays a bake with its middle at 0 and its lowest point at height 0, turned half round about the line from north to south', () => {
    // a hill, its top 100 east of the middle and 20 south of it, and 40 up: downward in the file
    const hill = meshOf([[1100, 10, 2020], [1000, 50, 2000], [1100, 50, 2100]]);
    const { land } = visitedBake(bake(2, { 1: hill }), { id: 'challenge-1', worldScale: 0.5 });
    const box = new THREE.Box3().setFromObject(land);
    expect([box.min.toArray(), box.max.toArray()]).toEqual([[-100, 0, -100], [100, 20, 100]]);
    expect(drawn(land, 'mesh_0_1')[0]).toEqual([-50, 20, 10]);
    expect(indexGround(land).heightAt(-49.9, 10.01)).toBeCloseTo(20, 0);
    expect(land.matrixWorld.determinant(), 'a turn, and no mirror').toBeGreaterThan(0);
  });

  it('has its trees apart from its land, which is ground to stand on', () => {
    const { land, trees } = visitedBake(bake(46), HERE), names = (root: THREE.Object3D) => root.children.map((o) => o.name);
    expect(names(trees)).toEqual(['mesh_0_40', 'mesh_0_41']);
    expect(names(land)).toHaveLength(44);
    expect(names(land).some((name) => names(trees).includes(name))).toBe(false);
    expect(visitedBake(bake(46), { id: 'challenge-1' }).trees.children).toEqual([]); // a place with no cards
  });

  it('has its trees where they lie in the file, as they are', () => {
    const tree = () => meshOf([[990, 57, 2050], [1010, 57, 2050], [1000, -43, 2050]]); // 100 high: downward in the file
    const { trees } = visitedBake(bake(42, { 40: tree() }), HERE), { land } = visitedBake(bake(42, { 40: tree() }), { ...HERE, id: 'challenge-1' });
    expect(drawn(trees, 'mesh_0_40')).toEqual(drawn(land, 'mesh_0_40')); // (no card there)
    expect(drawn(trees, 'mesh_0_40')).toEqual([[5, 0, 25], [-5, 0, 25], [0, 50, 25]]);
  });

  it("cuts out the backgrounds of a place's own cards and of nothing else", () => {
    const cutOut = (id: string, count: number): string[] => {
      const names: string[] = [];
      visited(bake(count), { id }).traverse((o) => { if (((o as THREE.Mesh).material as THREE.Material)?.alphaTest > 0) names.push(o.name); });
      return names;
    };
    expect(cutOut('template-02', 46)).toEqual(['mesh_0_40', 'mesh_0_41']);
    expect(cutOut('template-07', 35)).toEqual(['mesh_0_31']);
    expect(cutOut('challenge-1', 57)).toEqual([]);
  });

  it('takes out what lies in the box of a figure, and only that', () => {
    const { min, max } = BAKED_FIGURES['template-02'][0];
    // the file's middle is at (1000, 2000), and y and x grow the other way in it, y from the lowest point (50)
    const inFile = (x: number, y: number, z: number): Point => [1000 - x, 50 - y, 2000 + z];
    const [x, y, z] = [min[0] + 5, min[1] + 5, min[2] + 5];
    const figure = [inFile(x, y, z), inFile(x + 20, y, z), inFile(x, y + 60, z)];
    const pole = [inFile(x, y, z), inFile(x + 20, y, z), inFile(x, max[1] + 40, z)]; // stands in the box and out of it
    const wide = meshOf(panel(inFile(-900, 0, -900), inFile(900, 0, -900), inFile(900, 0, 900), inFile(-900, 0, 900)));
    const world = visited(bake(4, { 0: wide, 1: meshOf([...figure, ...pole]), 2: meshOf(figure) }), { id: 'template-02', worldScale: 1 });
    expect(drawn(world, 'mesh_0_1')).toEqual([[x, y, z], [x + 20, y, z], [x, max[1] + 40, z]]);
    expect(drawn(world, 'mesh_0_2')).toEqual([]);
    expect(drawn(world, 'mesh_0_0')).toHaveLength(6);
  });

  it('leaves what was loaded as it was: the next visit draws from it again', () => {
    const { min } = BAKED_FIGURES['template-02'][0], corner: Point = [1000 - min[0] - 5, 45 - min[1], 2005 + min[2]];
    const figure = meshOf([corner, [corner[0] - 20, corner[1], corner[2]], [corner[0], corner[1] - 60, corner[2]]]);
    const wide = meshOf(panel([100, 50, 1100], [1900, 50, 1100], [1900, 50, 2900], [100, 50, 2900]));
    const scene = bake(42, { 0: wide, 1: figure }), before = scene.children.map((o) => drawn(scene, o.name));
    const first = visited(scene, { ...HERE, worldScale: 1 }), second = visited(scene, { ...HERE, worldScale: 1 });
    expect(scene.children.map((o) => drawn(scene, o.name))).toEqual(before);
    for (const { name } of scene.children) expect(drawn(second, name)).toEqual(drawn(first, name));
    expect(drawn(first, 'mesh_0_1')).toEqual([]);
  });
});

describe('meadowBake', () => {
  it('has the ground in its middle at height 0, whatever lies lower elsewhere', () => {
    const hollow = meshOf([[1100, 50, 2000], [1200, 90, 2000], [1200, 90, 2100]]);
    const ground = indexGround(meadowBake(bake(2, { 1: hollow })));
    expect(ground.heightAt(0.001, 0.001)).toBeCloseTo(0);
    expect(ground.bounds).toEqual({ minX: -64, maxX: 64, minZ: -64, maxZ: 64 });
  });
});

// ---- the files themselves ----

describe.each(Object.keys(BAKED_CARDS))('%s (this machine only)', (id) => {
  const { model } = WORLD_DESTINATION_BY_ID[id];
  const load = async () => {
    const scene = await loadGlb(model);
    // in the file's own units, so that the tables can be read against it; and once with nothing done to it
    return { ...visitedBake(scene, { id, worldScale: 1 }), asLoaded: visitedBake(scene, { id: 'some other place', worldScale: 1 }).land };
  };
  const meshesOf = (root: THREE.Object3D) => {
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    return meshes;
  };
  /** the triangles `mesh` is drawn from, each its three corners in the world */
  const trianglesOf = (mesh: THREE.Mesh) => {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes: { position, uv } } = mesh.geometry;
    return Array.from({ length: (index?.count ?? position.count) / 3 }, (_, t) => [0, 1, 2].map((k) => {
      const i = index?.getX(t * 3 + k) ?? t * 3 + k;
      return { at: new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld), v: uv?.getY(i) ?? 0 };
    }));
  };
  const place = (p: THREE.Vector3) => p.toArray().map((n) => n.toFixed(2)).join();

  it.skipIf(!hasGlb(model))('stands every tree on its foot, where it grows', async () => {
    const { land, trees } = await load();
    const ground = indexGround(land);
    const gaps: number[] = [];
    for (const [a, b, c] of meshesOf(trees).flatMap(trianglesOf)) {
      // how far down the print one is at a place on the card, and how that changes a step up from there
      const down = (p: THREE.Vector3): number | undefined => THREE.Triangle.getInterpolation(
        p, a.at, b.at, c.at, new THREE.Vector2(a.v), new THREE.Vector2(b.v), new THREE.Vector2(c.v), new THREE.Vector2(),
      )?.x;
      const middle = new THREE.Vector3().add(a.at).add(b.at).add(c.at).divideScalar(3), above = middle.clone().setY(middle.y + 1);
      expect(down(above)).toBeLessThan(down(middle)!);
      const tip = Math.min(a.v, b.v, c.v);
      for (const foot of [a, b, c].filter((corner) => corner.v - tip > 0.5)) {
        const y = ground.heightAt(foot.at.x, foot.at.z);
        if (y !== null) gaps.push(foot.at.y - y);
      }
    }
    gaps.sort((a, b) => a - b);
    expect(gaps.length).toBeGreaterThan(20);
    // they were set out by eye, and on the steepest slopes some hang over it and as many are dug into it
    expect(Math.abs(gaps[Math.floor(gaps.length / 2)]), 'of the feet, the middle one: 40 are 3 m').toBeLessThan(40);
  });

  it.skipIf(!hasGlb(model) || !BAKED_FIGURES[id])('has no figure standing about, and is whole where they were', async () => {
    const { land, asLoaded } = await load();
    const inBox = BAKED_FIGURES[id].map(() => 0);
    const cut = new Set<string>(), left = new Set<string>();
    const after = meshesOf(land);
    meshesOf(asLoaded).filter((_, i) => !BAKED_CARDS[id].includes(i)).forEach((mesh, i) => {
      const kept = trianglesOf(after[i]);
      for (const triangle of kept) for (const { at: p } of triangle) left.add(place(p));
      if (kept.length === trianglesOf(mesh).length) return;
      const still = new Set(kept.map((t) => t.map((c) => place(c.at)).join('|')));
      for (const triangle of trianglesOf(mesh)) {
        if (still.has(triangle.map((c) => place(c.at)).join('|'))) continue;
        for (const { at: p } of triangle) cut.add(place(p));
        const [{ at: p }] = triangle;
        inBox[BAKED_FIGURES[id].findIndex(({ min, max }) => p.toArray().every((n, k) => n >= min[k] && n <= max[k]))]++;
      }
    });
    inBox.forEach((count, i) => expect(count, BAKED_FIGURES[id][i].who).toBeGreaterThan(300));
    expect([...cut].filter((p) => left.has(p)), 'corners of what was taken out that something left still has').toEqual([]);
  });
});
