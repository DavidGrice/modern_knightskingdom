import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { isCloth, unfurlGlb } from '@/lib/cloth';
import { FlameMaterial, flamesOf, setTurning } from '@/lib/flames';
import { dull, isTree } from '@/lib/landscape';
import { meshesOf } from '@/lib/meshesOf';
import { pictureName } from '@/lib/modelPictures';
import cloths from '@/lib/modelCloths.generated.json';
import colours from '@/lib/modelColours.generated.json';
import { UNIT } from '@/lib/scale';
import { hasFile, loadGlb } from '@/testing/assets';
import { BAKED_OVERHEAD, LEFT_OUT, PLATE_THICK, PLATES, ROADS, SET_ANEW, SET_OUT, type Triangles } from './data/bakes';
import { WORLD_DESTINATION_BY_ID } from './data/worlds';
import { indexGround } from './groundIndex';
import { LOTS, turned } from './realm/plan';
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
 *  400 by 400 round (1000, 2000), 50 up in the file, and the rest specks on it. `trees` of them are trees. */
function bake(count: number, meshes: Record<number, THREE.Mesh> = {}, trees: readonly number[] = []): THREE.Group {
  const [x, y, z] = [1000, 50, 2000];
  const ground = meshOf(panel([x - 200, y, z - 200], [x + 200, y, z - 200], [x + 200, y, z + 200], [x - 200, y, z + 200]));
  const speck = () => meshOf([[x, y, z], [x + 1, y, z], [x, y, z + 1]]);
  const root = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const mesh = meshes[i] ?? (i === 0 ? ground : speck());
    if (trees.includes(i)) mesh.material = dull(new THREE.MeshStandardMaterial({ name: 'tex180', map: new THREE.DataTexture(new Uint8Array(16), 2, 2) }));
    mesh.name = `mesh_0_${i}`;
    root.add(mesh);
  }
  return root;
}
/** one that is nothing but a square of grass, 400 units wide */
function grassy(): THREE.Group {
  const scene = bake(1), [square] = meshesOf(scene), { geometry } = square;
  square.material = new THREE.MeshLambertMaterial({ name: pictureName(184) });
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
  return scene;
}
const MIDDLE = { worldScale: 0.5, middle: [1000, 50, 2000] } as const;
const ELSEWHERE = { id: 'some other place', ...MIDDLE }; // which has nothing to take out or apart but trees

/** every corner the mesh `name` is drawn at, in the world */
function drawn(root: THREE.Object3D, name: string): Point[] {
  root.updateMatrixWorld(true);
  const mesh = root.getObjectByName(name) as THREE.Mesh, { index, attributes: { position } } = mesh.geometry;
  return Array.from({ length: index?.count ?? position.count }, (_, k) =>
    new THREE.Vector3().fromBufferAttribute(position, index?.getX(k) ?? k).applyMatrix4(mesh.matrixWorld).toArray());
}

describe('visitedBake', () => {
  it('lays a bake with its middle at 0 and at height 0, turned half round about the line from north to south', () => {
    // a hill, its top 100 east of the middle and 20 south of it, and 40 up: downward in the file
    const hill = meshOf([[1100, 10, 2020], [1000, 50, 2000], [1100, 50, 2100]]);
    const { land } = visitedBake(bake(2, { 1: hill }), ELSEWHERE);
    const box = new THREE.Box3().setFromObject(land);
    expect([box.min.toArray(), box.max.toArray()]).toEqual([[-100, 0, -100], [100, 20, 100]]);
    expect(drawn(land, 'mesh_0_1')[0]).toEqual([-50, 20, 10]);
    expect(indexGround(land).heightAt(-49.9, 10.01)).toBeCloseTo(20, 0);
    expect(land.matrixWorld.determinant(), 'a turn, and no mirror').toBeGreaterThan(0);
  });

  it('has its trees apart from its land, which is ground to stand on', () => {
    const { land, rest } = visitedBake(bake(5, {}, [1, 3]), ELSEWHERE), names = (root: THREE.Object3D) => root.children.map((o) => o.name);
    expect(names(rest)).toEqual(['mesh_0_1', 'mesh_0_3']);
    expect(names(land)).toEqual(['mesh_0_0', 'mesh_0_2', 'mesh_0_4']);
  });

  it('and its flags too', async () => {
    const castle = bake(2, { 1: meshOf(Array.from({ length: 3 * 142 }, (_, i): Point => [1000 + i % 3, 40, 2000 + (i % 2)])) });
    await unfurlGlb('06_l449500', castle.children as THREE.Mesh[]); // whose flag is from the 96th triangle of the second mesh on
    const { land, rest } = visitedBake(castle, ELSEWHERE), sizes = (root: THREE.Object3D) => meshesOf(root).map(({ geometry }) => geometry.getAttribute('position').count / 3);
    expect([sizes(land), sizes(rest)]).toEqual([[2, 142], [46]]);
  });

  it('has its trees where they lie in the file, as they are', () => {
    const tree = () => meshOf([[990, 57, 2050], [1010, 57, 2050], [1000, -43, 2050]]); // 100 high: downward in the file
    const { rest } = visitedBake(bake(3, { 1: tree() }, [1]), ELSEWHERE), { land } = visitedBake(bake(3, { 1: tree() }), ELSEWHERE);
    expect(drawn(rest, 'mesh_0_1')).toEqual(drawn(land, 'mesh_0_1')); // (no tree there)
    expect(drawn(rest, 'mesh_0_1')).toEqual([[5, -3.5, 25], [-5, -3.5, 25], [0, 46.5, 25]]);
  });

  describe('what is set out on it', () => {
    const place = { id: 'template-04', middle: [600, 0, 1300], worldScale: 0.5 } as const, times = UNIT / 0.5;
    const { box: [[ax, ay, az], [bx, by, bz]], ground } = SET_OUT[place.id]['a siege tower'], [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    // as wide, as deep and as high as the tower, but for a hair: from the middle of its floor, where the numbers are highest
    const tower: Point[] = [[ax, by, az], [bx, by, bz], [x, ay, z]].map(([px, py, pz]) => [x + 0.999 * (px - x), by + 0.999 * (py - by), z + 0.999 * (pz - z)]);

    it('stands on the ground, as large as beside a minifigure, on the spot where it was, and the land is as it was', () => {
      const loaded = meshOf([...tower, [ax - 1, by, az], [ax - 9, by, az], [ax - 1, ay, az]]), before = [...loaded.geometry.attributes.position.array];
      const root = bake(16, { 15: loaded }); // (in a mesh that none of the figures there has any triangles in)
      const [then, now] = [{ ...place, id: 'some other place' }, place].map((dest) => drawn(visitedBake(root, dest).land, 'mesh_0_15'));
      const floor = [600 - x, -ground, z - 1300].map((v) => 0.5 * v);
      now.slice(0, 3).forEach((corner, i) => {
        const fromItsFloor = [x - tower[i][0], by - tower[i][1], tower[i][2] - z];
        expect(corner).toEqual(fromItsFloor.map((v, k) => expect.closeTo(floor[k] + UNIT * v, 4)));
      });
      expect(now.slice(3)).toEqual(then.slice(3));
      expect([...loaded.geometry.attributes.position.array], 'what was loaded stays as it is').toEqual(before);
    });

    it('is no larger to whoever measures it than it is drawn', () => {
      const loaded = meshOf(tower);
      loaded.geometry.computeBoundingBox(); // (as a loader does)
      const { land } = visitedBake(bake(16, { 15: loaded }), place), corners = drawn(land, 'mesh_0_15').map((corner) => new THREE.Vector3(...corner));
      const [measured, is] = [new THREE.Box3().setFromObject(land.getObjectByName('mesh_0_15')!), new THREE.Box3().setFromPoints(corners)];
      expect([...measured.min, ...measured.max]).toEqual([...is.min, ...is.max].map((v) => expect.closeTo(v, 4)));
    });

    it('has its flags wave as those of a model of that size do', async () => {
      const castle = bake(2, { 1: meshOf(Array.from({ length: 142 }, () => tower).flat()) });
      await unfurlGlb('06_l449500', castle.children as THREE.Mesh[]);
      const [loaded, now] = [castle, visitedBake(castle, place).rest].map((root) => meshesOf(root).find(isCloth)!.geometry.attributes);
      const swing = ({ sway }: typeof now) => [sway.getX(0), sway.getY(0), sway.getZ(0)];
      expect(Math.hypot(...swing(loaded))).toBeGreaterThan(0.5);
      expect(swing(now)).toEqual(swing(loaded).map((v) => expect.closeTo(times * v, 6)));
      expect(now.run.getW(0)).toBeCloseTo(loaded.run.getW(0) / Math.sqrt(times), 4);
    });

    it('has its torches burn as large as it is', () => {
      const [w, h] = [bx - ax, by - ay], torch = new THREE.PlaneGeometry(w / 4, h / 4).toNonIndexed().translate(x, (ay + by) / 2, z);
      setTurning(torch, 0, 6);
      const { land } = visitedBake(bake(16, { 15: new THREE.Mesh(torch, new FlameMaterial()) }), place);
      const [flame] = flamesOf((land.getObjectByName('mesh_0_15') as THREE.Mesh).geometry), [loaded] = flamesOf(torch);
      expect(loaded.tall).toBeCloseTo(h / 4, 3);
      expect(flame.tall).toBeCloseTo(times * h / 4, 3);
    });
  });

  /** the triangles that `mesh` is drawn from, by their number in the file: each is a step farther east than the one before */
  const drawnOf = ({ geometry: { index, attributes: { position } } }: THREE.Mesh): number[] =>
    Array.from({ length: (index ?? position).count / 3 }, (_, t) => position.getX(index ? index.getX(3 * t) : 3 * t) - 1000);
  /** a bake with these triangles in it, and in each of its meshes some before them, between and after */
  function bakeWith(those: readonly Triangles[]): THREE.Group {
    const ends: number[] = [];
    for (const [mesh, first, count] of those) ends[mesh] = Math.max(ends[mesh] ?? 0, first + count);
    const triangles = (n: number) => meshOf(Array.from({ length: n }, (_, t): Point[] => [[1000 + t, 50, 2000], [1001 + t, 50, 2000], [1000 + t, 50, 2001]]).flat());
    return bake(ends.length, Object.fromEntries(Array.from(ends, (end, mesh) => [mesh, triangles((end ?? 0) + 7)])));
  }
  /** the numbers of those of them that are in the mesh `i` */
  const inMesh = (i: number, those: readonly Triangles[]): number[] =>
    those.filter(([of]) => of === i).flatMap(([, first, count]) => Array.from({ length: count }, (_, k) => first + k)).sort((a, b) => a - b);
  const figuresOf = (id: string) => Object.values(LEFT_OUT[id]).flat();
  const peopled = (id: string) => bakeWith(figuresOf(id));

  it('takes the figures out that stand about in it, and nothing else', () => {
    const { land } = visitedBake(peopled('template-07'), { ...MIDDLE, id: 'template-07' });
    const whole = meshesOf(peopled('template-07'));
    expect(meshesOf(land)).toHaveLength(whole.length);
    meshesOf(land).forEach((mesh, i) => {
      const theirs = inMesh(i, figuresOf('template-07'));
      expect(drawnOf(mesh), mesh.name).toEqual(drawnOf(whole[i]).filter((t) => !theirs.includes(t)));
    });
  });

  it.each(Object.keys(SET_ANEW))('takes the castles, the walls and the bridge out that are set down anew, and the road that is laid anew: %s', (id) => {
    const those = [LEFT_OUT, SET_ANEW].flatMap((of) => Object.values(of[id] ?? {}).flat()).concat(Object.values(PLATES[id] ?? {}).flatMap(({ all }) => all));
    const whole = meshesOf(bakeWith(those)), land = new Map(meshesOf(visitedBake(bakeWith(those), { ...MIDDLE, id }).land).map((mesh) => [mesh.name, mesh]));
    whole.forEach((mesh, i) => {
      const theirs = new Set(inMesh(i, those));
      expect(drawnOf(land.get(mesh.name)!), mesh.name).toEqual(drawnOf(mesh).filter((t) => !theirs.has(t)));
    });
  });

  it('does without a mesh that has nothing left in it', () => {
    const those = Object.values(SET_ANEW['template-05']).flat(), scene = bake(80); // (a triangle or two to a mesh)
    const names = meshesOf(visitedBake(scene, { ...MIDDLE, id: 'template-05' }).land).map(({ name }) => name);
    expect(names).toEqual(meshesOf(scene).flatMap(({ name }, i) => inMesh(i, those).includes(0) ? [] : [name]));
    expect([names.length > 0, names.length < 80]).toEqual([true, true]);
  });

  describe('a road', () => {
    /** a bake that has the plate each kind is laid from where it lies in the file: its underside in the first of its meshes, and its top,
     *  which points north and west there, in the second */
    function paved(id: string): THREE.Group {
      const corners: Point[][] = [];
      for (const { at: [x, under, z], runs: [[below, from], [above, on]] } of Object.values(PLATES[id])) {
        const top = under - PLATE_THICK, fill = (mesh: number, first: number, those: Point[]) => {
          const all = corners[mesh] ??= [];
          while (all.length < 3 * first) all.push([x, under, z]);
          all.splice(3 * first, those.length, ...those);
        };
        fill(below, from, [...panel([x - 128, under, z - 128], [x + 128, under, z - 128], [x + 128, under, z + 128], [x - 128, under, z + 128]),
          ...Array<Point>(24).fill([x, under, z])]);
        fill(above, on, [[x, top, z - 128], [x, top, z], [x - 128, top, z], [x, top, z], [x, top, z], [x, top, z]]);
      }
      return bake(corners.length, Object.fromEntries(corners.flatMap((those, mesh) => [[mesh, meshOf(those)]])));
    }
    /** the middle of each plate of the road and which ways the arrow on it points, as it is drawn (metres) */
    function plates(id: string) {
      const { land } = visitedBake(paved(id), WORLD_DESTINATION_BY_ID[id]);
      const drawnUp: Record<number, Point[]> = {}; // (the plates of one kind come after those of another in it)
      return Object.entries(PLATES[id]).flatMap(([kind, { runs: [[below], [above]] }]) => {
        const under = drawn(land, `mesh_0_${below} road`), top = drawnUp[above] ??= drawn(land, `mesh_0_${above} road`);
        return Array.from({ length: under.length / 30 }, () => top.splice(0, 6)).map((top, i) => {
          const box = new THREE.Box3().setFromPoints(under.slice(30 * i, 30 * i + 30).map((p) => new THREE.Vector3(...p))), [north, middle, west] = top;
          return { kind, box, top: middle[1], x: middle[0], z: middle[2], points: [north, west].map((p) => [Math.sign(Math.round(p[0] - middle[0])), Math.sign(Math.round(p[2] - middle[2]))]) };
        });
      });
    }

    it.each(Object.keys(ROADS))('has its plates where they are to be, as large as beside a minifigure, their feet on the ground and their tops as high as ever: %s', (id) => {
      const { middle: [, my] = [0, 0, 0], worldScale = 1 } = WORLD_DESTINATION_BY_ID[id], laid = plates(id);
      expect(laid.map(({ kind, x, z }) => [kind, x, z])).toEqual(Object.keys(PLATES[id]).flatMap((kind) => ROADS[id].laid.filter((plate) => plate.kind === kind)
        .map(({ x, z }) => [kind, expect.closeTo(x * worldScale, 3), expect.closeTo(z * worldScale, 3)])));
      for (const { kind, box, top } of laid) {
        const size = box.getSize(new THREE.Vector3());
        expect([size.x, size.z]).toEqual([expect.closeTo(256 * UNIT, 3), expect.closeTo(256 * UNIT, 3)]);
        expect(box.min.y).toBeCloseTo((my - ROADS[id].ground) * worldScale, 3);
        expect(top).toBeCloseTo((my - PLATES[id][kind].at[1] + PLATE_THICK) * worldScale, 3);
      }
    });

    it('is turned to the left by as many quarters as is written', () => {
      // (a plate that is not turned has its arrow to the north and, for the file is seen from below, to the east)
      const [NORTH, EAST, SOUTH, WEST] = [[0, -1], [1, 0], [0, 1], [-1, 0]], ways = [[NORTH, EAST], [WEST, NORTH], [SOUTH, WEST], [EAST, SOUTH]];
      expect(plates('template-03').map(({ points }) => points)).toEqual(Object.keys(PLATES['template-03'])
        .flatMap((kind) => ROADS['template-03'].laid.filter((plate) => plate.kind === kind).map(({ quarters }) => ways[quarters])));
    });
  });

  // (what is of polished metal, and what is of cloth, is in meshes of its own by then, which none of these tables speaks of:
  // lib/modelColours.ts, lib/cloth.ts)
  it('has no crown, no sword and no flag left in the air where somebody was taken out', () => {
    type Those = readonly { readonly runs?: readonly Triangles[] }[];
    /** which of `those` have triangles that are `gone` */
    const left = (those: Those, gone: readonly Triangles[]) => those.flatMap(({ runs = [] }) => runs).filter(([mesh, first, count]) => (
      gone.some(([of, from, many]) => of === mesh && from < first + count && first < from + many)));
    const people = (id: string) => Object.values(LEFT_OUT[id] ?? {}).flat();
    for (const [id, { metal = {} }] of Object.entries(colours as unknown as Readonly<Record<string, { readonly metal?: Readonly<Record<string, Those[number]>> }>>)) {
      expect(left(Object.values(metal), [...people(id), ...BAKED_OVERHEAD[id] ?? []]), id).toEqual([]); // (it would be ground, up there)
    }
    for (const [id, those] of Object.entries<Those>(cloths)) expect(left(those, people(id)), id).toEqual([]);
  });

  it('has what hangs overhead apart from its land, all of it and nothing else, where it hangs in the file', () => {
    const overhead = BAKED_OVERHEAD['challenge-2'], scene = bakeWith(overhead), whole = meshesOf(scene);
    const { land, rest } = visitedBake(scene, { ...MIDDLE, id: 'challenge-2' }), asItIs = visitedBake(scene, ELSEWHERE).land;
    const parts = new Map(meshesOf(rest).map((mesh) => [mesh.name, mesh]));
    expect(meshesOf(land)).toHaveLength(whole.length);
    meshesOf(land).forEach((mesh, i) => {
      const up = inMesh(i, overhead), part = parts.get(mesh.name);
      expect(drawnOf(mesh), mesh.name).toEqual(drawnOf(whole[i]).filter((t) => !up.includes(t)));
      expect(part ? drawnOf(part) : [], mesh.name).toEqual(up);
      if (part) expect(drawn(rest, mesh.name)).toEqual(up.flatMap((t) => drawn(asItIs, mesh.name).slice(3 * t, 3 * t + 3)));
    });
    expect(parts.size).toBe(new Set(overhead.map(([mesh]) => mesh)).size);
  });

  it('takes them out of a mesh whose triangles share their corners too', () => {
    const shared = peopled('template-07');
    for (const { geometry } of meshesOf(shared)) geometry.setIndex(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i));
    const [plain, indexed] = [peopled('template-07'), shared].map((scene) => meshesOf(visitedBake(scene, { ...MIDDLE, id: 'template-07' }).land).map(drawnOf));
    expect(indexed).toEqual(plain);
  });

  it('has ground wherever the landscape leaves some out, in the worlds of the realm: to the edge of their lots there', () => {
    const [there, elsewhere] = ['template-08', 'challenge-1'].map((id) => {
      const { land, rest } = visitedBake(grassy(), { ...MIDDLE, id });
      return [land, rest].map((part) => indexGround(part).bounds);
    });
    expect(elsewhere).toEqual([{ minX: -100, maxX: 100, minZ: -100, maxZ: 100 }, null]);
    const { halfX, halfZ } = LOTS['template-08'];
    expect(there[0]).toEqual({ minX: -halfX, maxX: halfX, minZ: -halfZ, maxZ: halfZ });
  });

  it('is turned as its place in the realm is, clockwise from above, with all that is on it', () => {
    const scene = bake(2, { 1: meshOf([[1100, 10, 2020], [1000, 50, 2000], [1100, 50, 2100]]) }); // (the hill is 100 west of the middle, in the file)
    const [asItIs, ...turns] = [0, 1, 2, 3].map((quarters) => drawn(visitedBake(scene, { ...ELSEWHERE, quarters }).land, 'mesh_0_1'));
    expect(asItIs[0]).toEqual([-50, 20, 10]);
    turns.forEach((corners, i) => corners.forEach(([x, y, z], k) => {
      const [wx, wy, wz] = asItIs[k], to = turned({ x: wx, z: wz }, i + 1);
      expect([x, y, z]).toEqual([to.x, wy, to.z].map((n) => expect.closeTo(n, 6)));
    }));
  });

  it("has a hem hang from the land's edges there, which is nothing to stand on", () => {
    const [there, elsewhere] = ['template-08', 'challenge-1'].map((id) => visitedBake(grassy(), { ...MIDDLE, id }));
    const hems = ({ rest }: { rest: THREE.Object3D }) => meshesOf(rest).map((mesh) => new THREE.Box3().setFromObject(mesh)).filter(({ min, max }) => max.y - min.y === 0.5);
    expect(hems(elsewhere)).toEqual([]);
    expect(hems(there).map(({ min, max }) => [min, max].map((v) => v.toArray().map((n) => Math.round(n * 1000) / 1000 + 0)))).toEqual([[[-100.1, -0.5, -100.1], [100.1, 0, 100.1]]]);
    // (the land keeps its own height right up to its edge, and what is made begins there)
    const { heightAt } = indexGround(there.land);
    expect([heightAt(99.99, 0), heightAt(100.05, 0)]).toEqual([0, expect.closeTo(-0.02, 2)]);
  });

  it('has a wall under land that hovers there, and every tree with its foot in the ground', () => {
    // a meadow 40 by 40 units, 20 over the other, and two trees that stand as high: one beside it, and one out past the
    // edge of the land, where there is but what is made (heights go downwards in a file)
    const scene = grassy(), [level] = meshesOf(scene), hovering = level.clone(), [x, y, z] = [1100, 30, 2000];
    hovering.geometry = level.geometry.clone().applyMatrix4(new THREE.Matrix4().makeScale(0.1, 1, 0.1).setPosition(x - 100, y - 50, z * 0.9));
    const trees = [900, 760].map((at) => {
      const tree = meshOf(panel([at, 30, 2000], [at + 10, 30, 2000], [at + 10, 10, 2000], [at, 10, 2000]));
      tree.material = dull(new THREE.MeshStandardMaterial({ name: 'tex180', map: new THREE.DataTexture(new Uint8Array(16), 2, 2) }));
      return tree;
    });
    scene.add(hovering, ...trees);
    const [there, elsewhere] = ['template-08', 'challenge-1'].map((id) => {
      const { rest, trees: told } = visitedBake(scene, { ...MIDDLE, id }), [trees, others] = [true, false].map((is) => meshesOf(rest).filter(({ material }) => isTree(material) === is));
      rest.updateMatrixWorld(true);
      // what is met half way between the two meadows, from each side
      const met = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => (
        new THREE.Raycaster(new THREE.Vector3(-50 - 30 * dx, 5, -30 * dz), new THREE.Vector3(dx, 0, dz)).intersectObjects(others)[0]?.distance));
      return { met, feet: trees.map((tree) => new THREE.Box3().setFromObject(tree).min.y), told };
    });
    expect(elsewhere).toEqual({ met: [undefined, undefined, undefined, undefined], feet: [10, 10], told: [] });
    expect(there.told).toEqual([905, 765].map((at) => ({ x: expect.closeTo((1000 - at) / 2, 3), z: expect.closeTo(0, 3), r: 2.5 }))); // (for the map)
    expect(there.feet).toEqual([expect.closeTo(-0.2, 5), expect.closeTo(-0.21, 1)]); // (what is made begins two centimetres lower)
    for (const far of there.met) expect(Math.abs(far - 20)).toBeLessThan(0.31);
  });

  it('leaves what was loaded as it was: the next visit draws from it again', () => {
    const there = { ...MIDDLE, id: 'template-07' }, scene = peopled('template-07'), before = meshesOf(scene).map(drawnOf);
    const [first, second] = [visitedBake(scene, there), visitedBake(scene, there)].map(({ land }) => meshesOf(land));
    expect(meshesOf(scene).map(drawnOf)).toEqual(before);
    expect(second.map(drawnOf)).toEqual(first.map(drawnOf));
    expect(first.map(drawnOf)).not.toEqual(before);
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

describe.each(Object.keys(BAKED_OVERHEAD))('%s (this machine only)', (id) => {
  const { model, middle } = WORLD_DESTINATION_BY_ID[id];

  it.skipIf(!hasFile(model))("has its castle's drawbridge up, and the way to the gate free beneath it", async () => {
    const { land, rest } = visitedBake(await loadGlb(model), { id, middle }), ground = indexGround(land);
    rest.remove(...meshesOf(rest).filter(isCloth)); // (its flags fly from every tower)
    const { min, max } = new THREE.Box3().setFromObject(rest);
    // the bridge, 48 units wide, stood up at the gate, and over it the banner on its pole: all of it out of reach
    expect([max.x - min.x, max.y - min.y, max.z - min.z].map((n) => Math.round(n))).toEqual([15, 52, 28]);
    expect(min.y).toBeGreaterThan(3);
    // the ground goes on beneath them from the road to the gate, no higher than a kerb
    for (const x of [min.x + 1, (min.x + max.x) / 2, max.x - 1]) {
      for (let z = min.z - 5; z < min.z + 22; z += 0.5) expect(ground.heightAt(x, z), `${x}, ${z}`).toBeLessThan(1.1);
    }
  });
});

const WORLDS = Array.from({ length: 8 }, (_, i) => `template-0${i + 1}`);
describe.each(WORLDS)('%s (this machine only)', (id) => {
  const dest = WORLD_DESTINATION_BY_ID[id], { model } = dest;
  /** the triangles `mesh` is drawn from, each its three corners in the world */
  const trianglesOf = (mesh: THREE.Mesh) => {
    mesh.updateWorldMatrix(true, false);
    const { index, attributes: { position, uv } } = mesh.geometry;
    return Array.from({ length: (index?.count ?? position.count) / 3 }, (_, t) => [0, 1, 2].map((k) => {
      const i = index?.getX(t * 3 + k) ?? t * 3 + k;
      return { at: new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld), v: uv?.getY(i) ?? 0 };
    }));
  };
  const place = (p: THREE.Vector3) => p.toArray().map((n) => n.toFixed(3)).join();

  it.skipIf(!hasFile(model))('has ground everywhere, as far as one can walk, and its trees the right way up', async () => {
    const { land, rest } = visitedBake(await loadGlb(model), dest);
    const ground = indexGround(land), { cols, rows, heights } = ground.survey();
    const bare = heights.filter((y, at) => Number.isNaN(y) && at % cols > 0 && at % cols < cols - 1 && at >= cols && at < cols * (rows - 1));
    expect([bare.length, heights.length > 5e5]).toEqual([0, true]);
    const gaps: number[] = [];
    for (const [a, b, c] of meshesOf(rest).filter(({ material }) => isTree(material)).flatMap(trianglesOf)) {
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
    expect(Math.abs(gaps[Math.floor(gaps.length / 2)]), 'of the feet, the middle one').toBeLessThan(3);
  });

  it.skipIf(!hasFile(model) || !SET_OUT[id])('has all that is set out on it whole, as large as beside a minifigure, and on the ground', async () => {
    const scene = await loadGlb(model), { land, rest } = visitedBake(scene, dest), ground = indexGround(land);
    rest.updateMatrixWorld(true);
    // the same meshes in the same order, in two groups, but those that have nothing left in them
    const laid = { land: meshesOf(land), rest: meshesOf(rest) };
    const meshes = meshesOf(scene).flatMap((loaded) => {
      const theirs = laid[isTree(loaded.material) || isCloth(loaded) ? 'rest' : 'land'];
      return theirs[0]?.name === loaded.name ? [{ loaded, laid: theirs.shift()! }] : [];
    });
    for (const [what, { box: [low, high] }] of Object.entries(SET_OUT[id])) {
      const box = new THREE.Box3(new THREE.Vector3().fromArray(low), new THREE.Vector3().fromArray(high)), now = new THREE.Box3(), at = new THREE.Vector3();
      let triangles = 0;
      for (const mesh of meshes) {
        const [before, after] = [mesh.loaded, mesh.laid].map(({ geometry }) => geometry.getAttribute('position'));
        for (let i = 0; i < before.count; i += 3) {
          const inside = [0, 1, 2].filter((k) => box.containsPoint(at.fromBufferAttribute(before, i + k)));
          if (!inside.length) continue;
          expect(inside, `${what}: triangle ${i / 3} of ${mesh.loaded.name}`).toHaveLength(3);
          for (const k of inside) now.expandByPoint(at.fromBufferAttribute(after, i + k).applyMatrix4(mesh.laid.matrixWorld));
          triangles++;
        }
      }
      expect(triangles, what).toBeGreaterThan(9);
      // (the table has the boxes 0.02 wider, to every side, than what is in them)
      expect(now.getSize(at).toArray().map((v) => v / UNIT), what).toEqual(low.map((v, k) => expect.closeTo(high[k] - v - 0.04, 1)));
      const { x, z } = now.getCenter(new THREE.Vector3()), [mx, , mz] = dest.middle!, scale = dest.worldScale!;
      expect([x, z], what).toEqual([(mx - (low[0] + high[0]) / 2) * scale, ((low[2] + high[2]) / 2 - mz) * scale].map((v) => expect.closeTo(v, 2)));
      for (const px of [now.min.x - 0.3, now.max.x + 0.3]) {
        for (const pz of [now.min.z - 0.3, now.max.z + 0.3]) expect(ground.heightAt(px, pz)! - now.min.y, what).toBeCloseTo(0, 1);
      }
    }
  });

  it.skipIf(!hasFile(model) || !LEFT_OUT[id])('has nobody standing about, and is whole where they were', async () => {
    const scene = await loadGlb(model), [land, asLoaded] = [dest, { ...dest, id: 'some other place' }].map((of) => visitedBake(scene, of).land);
    const were = meshesOf(asLoaded).map(trianglesOf), left = new Set(meshesOf(land).flatMap(trianglesOf).flat().map(({ at }) => place(at)));
    for (const [who, triangles] of Object.entries(LEFT_OUT[id])) {
      const corners = triangles.flatMap(([mesh, first, count]) => were[mesh].slice(first, first + count)).flat().map(({ at }) => at);
      const { x, y, z } = new THREE.Box3().setFromPoints(corners).getSize(new THREE.Vector3());
      expect(corners.length, who).toBeGreaterThan(900);
      expect([who, y > 3 && y < 6, Math.max(x, z) < 7.9]).toEqual([who, true, true]); // one figure, or a rider and his lance
      expect(corners.map(place).filter((p) => left.has(p)), `corners of ${who} that something left still has`).toEqual([]);
    }
  });
});
