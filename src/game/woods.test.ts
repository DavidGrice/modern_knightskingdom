import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { dull, isTree } from '@/lib/landscape';
import { meshesOf } from '@/lib/meshesOf';
import { pictureName } from '@/lib/modelPictures';
import { hasFile, loadGlb } from '@/testing/assets';
import { slope } from '@/testing/ground';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { indexGround } from './groundIndex';
import { visitedBake } from './templateBake';
import { plantTrees } from './woods';

type Point = readonly [x: number, y: number, z: number];

const leaves = () => dull(new THREE.MeshStandardMaterial({ name: pictureName(180), map: new THREE.DataTexture(new Uint8Array(16), 2, 2) }));
/** Cards with trees on them, side by side in one row: each from one of these feet to the next, and `tall` metres high. */
function row(feet: readonly Point[], tall = 10, material: THREE.Material = leaves()): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(feet.flatMap(([x, y, z]) => [x, y, z, x, y + tall, z]), 3));
  geometry.setIndex(feet.slice(1).flatMap((_, i) => [0, 2, 3, 0, 3, 1].map((n) => 2 * i + n)));
  return new THREE.Mesh(geometry, material);
}
/** where the corners of `mesh` are in the world */
function cornersOf(mesh: THREE.Mesh): THREE.Vector3[] {
  mesh.updateWorldMatrix(true, false);
  const { position } = mesh.geometry.attributes;
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
}
/** the feet of a row, as high as they are once it is planted on `land`; its cards are upright and as tall as they were */
function planted(feet: readonly Point[], ...land: THREE.Object3D[]): number[] {
  const mesh = row(feet);
  plantTrees(new THREE.Group().add(mesh), indexGround(new THREE.Group().add(...land)));
  const at = cornersOf(mesh);
  feet.forEach(([x, , z], i) => {
    const [foot, top] = [at[2 * i], at[2 * i + 1]];
    expect([foot.x, foot.z, top.x, top.z, top.y - foot.y].map((n) => Math.round(n * 1e4) / 1e4)).toEqual([x, z, x, z, 10]);
  });
  return feet.map((_, i) => at[2 * i].y);
}
const near = (...heights: number[]) => heights.map((y) => expect.closeTo(y, 4));

describe('a tree that hovers', () => {
  const meadow = slope(-100, 100, -100, 100, 1);

  it('comes down until its foot is in the ground, and one that stands in it already stays', () => {
    expect(planted([[-5, 9, 0], [5, 9, 0]], meadow)).toEqual(near(0.8, 0.8));
    expect(planted([[-5, 0.7, 0], [5, 0.7, 0]], meadow)).toEqual(near(0.7, 0.7));
    expect(planted([[-5, -6, 0], [5, -6, 0]], meadow)).toEqual(near(-6, -6)); // (too deep in it: a small tree)
  });

  it('stands by the trunk in the middle of its card, however far its sides hang over a slope', () => {
    // the ground goes up half a metre for one to the east: the trunk goes from 1.25 metres to the west of the middle as far to the east
    const hill = slope(-100, 100, -100, 100, -50, 50);
    expect(planted([[-5, 6, 0], [5, 6, 0]], hill)).toEqual(near(-0.825, -0.825));
    expect(planted([[0, 6, -5], [0, 6, 5]], hill)).toEqual(near(-0.2, -0.2)); // (across the slope it is as high on both sides)
    // and a card may go up along its slope with it
    expect(planted([[-5, 1.5, 0], [5, 6.5, 0]], hill)).toEqual(near(-2.7, 2.3));
  });

  it('comes down with all of its cards, if two of them cross: as far as the lowest of them', () => {
    const hill = slope(-100, 100, -100, 100, -50, 50), tree = row([[-3, 4, 0], [3, 4, 0], [0, 5, 3], [0, 5, -3]], 8);
    plantTrees(new THREE.Group().add(tree), indexGround(new THREE.Group().add(hill)));
    const wide = Math.hypot(6, 6);
    expect(cornersOf(tree).filter((_, i) => i % 2 === 0).map(({ y }) => y)).toEqual(near(...[0, 0, 1, 1].map((more) => more - 0.2 - (wide / 8) / 2)));
  });

  it('comes down by itself: the next one, which no corner joins to it, is another', () => {
    const [here, there] = [row([[-5, 9, 0], [5, 9, 0]]), row([[20, 0.5, 0], [30, 0.5, 0]])], both = new THREE.BufferGeometry();
    both.setAttribute('position', new THREE.Float32BufferAttribute([here, there].flatMap((mesh) => [...mesh.geometry.attributes.position.array]), 3));
    both.setIndex([0, 4].flatMap((from) => [...here.geometry.index!.array].map((n) => n + from)));
    for (const geometry of [both, both.toNonIndexed()]) {
      const mesh = new THREE.Mesh(geometry, leaves());
      plantTrees(new THREE.Group().add(mesh), indexGround(new THREE.Group().add(meadow)));
      expect([...new Set(cornersOf(mesh).map(({ x, y }) => `${x < 10 ? 'here' : 'there'} ${y.toFixed(2)}`))].sort()).toEqual(['here 0.80', 'here 10.80', 'there 0.50', 'there 10.50']);
    }
  });

  it('stays where it is over no ground at all, and so does whatever is no tree', () => {
    expect(planted([[195, 9, 0], [205, 9, 0]], meadow)).toEqual(near(9, 9));
    const sign = row([[-5, 9, 0], [5, 9, 0]], 10, new THREE.MeshLambertMaterial({ name: pictureName(184) }));
    plantTrees(new THREE.Group().add(sign), indexGround(new THREE.Group().add(meadow)));
    expect(cornersOf(sign)[0].y).toBe(9);
  });

  it('is one of its own: what was loaded stays as it is, and is drawn as it is where nothing hovers', () => {
    const [hovers, stands] = [row([[-5, 9, 0], [5, 9, 0]]), row([[-5, 0.5, 20], [5, 0.5, 20]])], loaded = [hovers, stands].map(({ geometry }) => geometry);
    loaded[0].computeBoundingBox();
    plantTrees(new THREE.Group().add(hovers, stands), indexGround(new THREE.Group().add(meadow)));
    expect([hovers.geometry === loaded[0], stands.geometry === loaded[1]]).toEqual([false, true]);
    expect(loaded[0].attributes.position.getY(0)).toBe(9);
    hovers.geometry.computeBoundingSphere();
    expect([hovers.geometry.boundingBox, hovers.geometry.boundingSphere!.center.y]).toEqual([null, expect.closeTo(5.8, 4)]);
  });

  it('comes down in the world, however large and whichever way round the landscape it is in is laid', () => {
    const mesh = row([[-50, 90, 0], [50, 90, 0]], 100), rest = new THREE.Group().add(mesh);
    rest.scale.setScalar(0.1);
    rest.rotation.set(0, 1, 0);
    rest.position.set(3, 2, 4);
    plantTrees(rest, indexGround(new THREE.Group().add(meadow)));
    expect(cornersOf(mesh).map(({ y }) => y)).toEqual(near(0.8, 10.8, 0.8, 10.8));
  });
});

describe('a wood', () => {
  /** how far a wood planted on `land` is over the ground at each quarter of a metre from its first foot to its last */
  const over = (feet: readonly Point[], heights: readonly number[], ...land: THREE.Object3D[]): number[] => {
    const { heightAt } = indexGround(new THREE.Group().add(...land));
    return feet.slice(1).flatMap(([x1, , z1], i) => {
      const [x0, , z0] = feet[i], many = Math.ceil(Math.hypot(x1 - x0, z1 - z0) * 4);
      return Array.from({ length: many + 1 }, (_, k) => heights[i] + ((heights[i + 1] - heights[i]) * k) / many - heightAt(x0 + ((x1 - x0) * k) / many, z0 + ((z1 - z0) * k) / many)!);
    });
  };

  it('goes up hill and down dale with the ground, each of its cards as far as it needs to', () => {
    // level at 0, then up to 12 in twenty metres, and level again
    const land = [slope(-50, 0, -50, 50, 0), slope(0, 20, -50, 50, 0, 12), slope(20, 80, -50, 50, 12)];
    const feet: Point[] = [[-20, 14, 0], [-10, 14, 0], [0, 14, 0], [10, 14, 0], [20, 14, 0], [30, 14, 0]];
    expect(planted(feet, ...land)).toEqual(near(-0.2, -0.2, -0.2, 5.8, 11.8, 11.8));
    // one that stands at its foot already goes on standing there, and comes down where it does not
    expect(planted([[-20, -0.2, 0], [-10, -0.2, 0], [0, 3, 0], [10, 5, 0], [20, 9, 0]], ...land)).toEqual(near(-0.2, -0.2, -0.2, 5, 9));
  });

  it('stays as tall and leans as far as it did: the upper corners of a card come down with the lower ones they stand over', () => {
    // five metres back for twenty up, along a slope: and its middle feet are over a hollow
    const land = [slope(-50, 10, -50, 50, 0, 6), slope(10, 60, -50, 50, 6, 0)], feet: Point[] = [[-20, 8, 0], [-10, 8, 0], [0, 8, 0], [10, 8, 0], [20, 8, 0]];
    const wood = row(feet, 20), { position } = wood.geometry.attributes;
    feet.forEach((_, i) => position.setZ(2 * i + 1, 5));
    plantTrees(new THREE.Group().add(wood), indexGround(new THREE.Group().add(...land)));
    const at = cornersOf(wood), heights = feet.map((_, i) => at[2 * i].y);
    expect(at.filter((_, i) => i % 2).map(({ y }, i) => y - heights[i])).toEqual(near(20, 20, 20, 20, 20));
    expect([Math.max(...over(feet, heights, ...land)) < 0, Math.min(...heights) > 1.5]).toEqual([true, true]);
  });

  it('comes down on both sides of a hollow that lies between two of its spots, and nowhere farther off', () => {
    // a ditch five metres deep, half way between the feet at 0 and at 12
    const land = [slope(-50, 3, -50, 50, 0), slope(3, 6, -50, 50, 0, -5), slope(6, 9, -50, 50, -5, 0), slope(9, 80, -50, 50, 0)];
    const feet: Point[] = [[-24, 2, 0], [-12, 2, 0], [0, 2, 0], [12, 2, 0], [24, 2, 0]], heights = planted(feet, ...land);
    expect(heights).toEqual(near(-0.2, -0.2, -5.2, -5.2, -0.2)); // (no more than has to be: it is five metres deep half way)
    expect(Math.max(...over(feet, heights, ...land))).toBeLessThan(0);
    // one that is nearer to the one of them has that come down by more
    const aside: Point[] = [[-24, 2, 0], [-12, 2, 0], [3, 2, 0], [15, 2, 0], [27, 2, 0]], uneven = planted(aside, ...land);
    expect(Math.max(...over(aside, uneven, ...land))).toBeLessThan(0);
    expect([uneven[2] < uneven[3], uneven[3] < -0.3, uneven[3] > -3, uneven[4]]).toEqual([true, true, true, ...near(-0.2)]);
  });
});

describe('where the trees are, for a map', () => {
  const meadow = () => indexGround(new THREE.Group().add(slope(-100, 100, -100, 100, 1)));
  const told = (...meshes: THREE.Object3D[]) => plantTrees(new THREE.Group().add(...meshes), meadow());

  it('is in the middle of a card, as wide as it is; two that cross are one tree, and what is no tree is none', () => {
    expect(told(row([[-5, 9, 2], [5, 9, 2]]))).toEqual([{ x: 0, z: 2, r: 5 }]);
    expect(told(row([[-3, 4, 0], [3, 4, 0], [0, 5, 3], [0, 5, -3]], 8))).toEqual([{ x: 0, z: 0, r: 3 }]);
    expect(told(row([[-5, 9, 0], [5, 9, 0]], 10, new THREE.MeshLambertMaterial({ name: pictureName(184) })))).toEqual([]);
    // (whether it had to come down, stood already, or has no ground under it)
    expect(told(row([[-5, 0.5, 0], [5, 0.5, 0]]), row([[300, 9, 0], [306, 9, 0]]))).toEqual([{ x: 0, z: 0, r: 5 }, { x: 303, z: 0, r: 3 }]);
  });

  it('is one beside the other all along a wood, whichever way that goes', () => {
    const wood = told(row([[-23, 1, 0], [0, 1, 0], [23, 1, 0], [23, 1, 23]]));
    expect(wood).toHaveLength(15);
    expect(wood.slice(0, 10).map(({ x, z }) => [x, z])).toEqual(Array.from({ length: 10 }, (_, k) => [expect.closeTo(-20.7 + 4.6 * k, 6), 0]));
    expect(wood.slice(10).map(({ x, z }) => [x, z])).toEqual(Array.from({ length: 5 }, (_, k) => [23, expect.closeTo(2.3 + 4.6 * k, 6)]));
    // (their branches meet)
    for (const { r } of wood) expect(r).toBeGreaterThan(2.3);
  });

  it('is told in the world, however the landscape they are in is laid', () => {
    const rest = new THREE.Group().add(row([[-50, 90, 0], [50, 90, 0]], 100));
    rest.scale.setScalar(0.1);
    rest.position.set(3, 2, 4);
    expect(plantTrees(rest, meadow())).toEqual([{ x: expect.closeTo(3, 6), z: expect.closeTo(4, 6), r: expect.closeTo(5, 6) }]);
  });
});

describe('the trees of the eight worlds (this machine only)', () => {
  const WORLDS = Array.from({ length: 8 }, (_, i) => WORLD_DESTINATION_BY_ID[`template-0${i + 1}`]);

  /** what a tree or a wood stands on: those sides of its triangles that all else of these is over, from corner to corner */
  function standsOn(triangles: readonly THREE.Vector3[][]): [THREE.Vector3, THREE.Vector3][] {
    const sides = new Map<string, { ends: [THREE.Vector3, THREE.Vector3]; others: THREE.Vector3[] }>();
    for (const triangle of triangles) {
      triangle.forEach((p, i) => {
        const [q, other] = [triangle[(i + 1) % 3], triangle[(i + 2) % 3]], known = [p, q].map(({ x, y, z }) => `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`).sort().join();
        sides.set(known, { ends: [p, q], others: [...sides.get(known)?.others ?? [], other] });
      });
    }
    return [...sides.values()].filter(({ ends: [p, q], others }) => {
      const along = q.clone().sub(p).setY(0), long = along.length();
      if (Math.abs(q.y - p.y) > 1.5 * long) return false; // (one of its upright sides: some lean)
      return others.every((other) => other.y > p.y + (q.y - p.y) * THREE.MathUtils.clamp(other.clone().sub(p).dot(along) / long ** 2, 0, 1));
    }).map(({ ends }) => ends);
  }
  /** the triangles of a mesh, those together that share a corner */
  function together(mesh: THREE.Mesh): THREE.Vector3[][][] {
    const { index } = mesh.geometry, corners = cornersOf(mesh), groups: { triangles: THREE.Vector3[][]; at: Set<string> }[] = [];
    for (let i = 0; i < (index?.count ?? corners.length); i += 3) {
      const triangle = [0, 1, 2].map((k) => corners[index?.getX(i + k) ?? i + k]), at = triangle.map((p) => p.toArray().map((n) => n.toFixed(2)).join());
      const joined = groups.filter((group) => at.some((spot) => group.at.has(spot)));
      for (const group of joined) groups.splice(groups.indexOf(group), 1);
      groups.push({ triangles: [triangle, ...joined.flatMap((group) => group.triangles)], at: new Set([...at, ...joined.flatMap((group) => [...group.at])]) });
    }
    return groups.map(({ triangles }) => triangles);
  }

  it.skipIf(!WORLDS.every(({ model }) => hasFile(model)))('all stand on the ground: a tree with its trunk, a wood all along', async () => {
    const found = { trees: 0, woods: 0 };
    for (const dest of WORLDS) {
      const { land, rest } = visitedBake(await loadGlb(dest.model), dest), { heightAt } = indexGround(land), over: number[] = [];
      for (const one of meshesOf(rest).filter(({ material }) => isTree(material)).flatMap(together)) {
        const { x, z } = new THREE.Box3().setFromPoints(one.flat()).getSize(new THREE.Vector3()), wood = Math.hypot(x, z) > 16;
        found[wood ? 'woods' : 'trees']++;
        // (one of two cards that cross, cut to the tree's shape, is of more than four triangles, and stands on its lowest corner)
        const feet = !wood && one.length > 4 ? [one.flat().reduce((p, q) => (q.y < p.y ? q : p))] : standsOn(one).flatMap(([p, q]) => {
          const [first, last] = wood ? [0, 1] : [0.375, 0.625]; // (the trunk is a quarter of a card, in the middle)
          return Array.from({ length: 51 }, (_, k) => p.clone().lerp(q, first + ((last - first) * k) / 50));
        });
        expect(feet.length).toBeGreaterThan(0);
        over.push(...feet.map((foot) => foot.y - heightAt(foot.x, foot.z)!));
      }
      expect(over.length, dest.id).toBeGreaterThan(15);
      expect(Math.max(...over), dest.id).toBeLessThan(0.3);
    }
    expect(found.trees).toBeGreaterThan(1000);
    expect(found.woods).toBeGreaterThan(200);
  }, 60_000);
});
