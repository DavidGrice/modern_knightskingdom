import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { pictureName } from '@/lib/modelPictures';
import { slope } from '@/testing/ground';
import { hemOf } from './cracks';

const GRASS = 184, ROCK = 186, MOSS = 185, SAND = 177, BANK = 189;

/** a piece of a landscape in the picture `number`, as slope() lays it: from x0 to x1 and z0 to z1, y0 high along its west side,
 *  y1 along its east. It shows from above only, so that one sees through what looks the wrong way. */
function piece(number: number, ...as: Parameters<typeof slope>): THREE.Mesh {
  const mesh = slope(...as), { position } = mesh.geometry.attributes;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: position.count }, (_, i) => [position.getX(i) / 8, position.getZ(i) / 8]).flat(), 2));
  mesh.material = new THREE.MeshLambertMaterial({ name: pictureName(number) });
  return mesh;
}
const all = (...of: THREE.Object3D[]) => new THREE.Group().add(...of);

/** the triangles that hang there: where each has its corners, what it wears, and what else it has at them */
function hanging(land: THREE.Object3D) {
  const mesh = hemOf(land);
  if (!mesh) return [];
  const { attributes: { position, normal, uv }, groups } = mesh.geometry;
  return groups.flatMap(({ start, count, materialIndex }) => Array.from({ length: count / 3 }, (_, t) => {
    const of = [0, 1, 2].map((i) => start + 3 * t + i);
    return {
      wears: (mesh.material as THREE.Material[])[materialIndex!], at: of.map((i) => new THREE.Vector3().fromBufferAttribute(position, i)),
      up: of.map((i) => new THREE.Vector3().fromBufferAttribute(normal, i)), picture: of.map((i) => [uv.getX(i), uv.getY(i)]),
    };
  }));
}
/** each edge's hem, where nothing hangs but hems: two triangles, and four corners */
function hems(land: THREE.Object3D) {
  const all = hanging(land);
  return Array.from({ length: all.length / 2 }, (_, n) => {
    const [p, q] = all.slice(2 * n, 2 * n + 2), at = [...p.at, q.at[2]];
    expect([q.at[0], q.at[1]]).toEqual([p.at[0], p.at[2]]);
    return { wears: p.wears, at, edge: at.slice(0, 2), under: at.slice(2), up: [...p.up, q.up[2]], picture: [...p.picture, q.picture[2]] };
  });
}
const spots = (of: readonly THREE.Vector3[]) => of.map(({ x, y, z }) => [x, y, z].map((n) => Math.round(n * 1000) / 1000 + 0));

describe("the hems of a landscape's pieces", () => {
  it('hang from every edge that nothing shares, half a metre down and a little outwards', () => {
    const [west, south, east, north] = [[-0.1, 0], [0, 0.1], [0.1, 0], [0, -0.1]];
    const found = hems(piece(GRASS, 0, 10, 0, 20, 5));
    expect(found).toHaveLength(4);
    for (const { edge, under } of found) {
      const [p, q] = spots(edge), out = p[0] === q[0] ? (p[0] === 0 ? west : east) : p[2] === 0 ? north : south;
      expect(spots(under)).toEqual([q, p].map(([x, y, z]) => [x + out[0], y - 0.5, z + out[1]]));
    }
  });

  it('do not hang where two of them meet corner to corner, but do where one has a corner that the other has not', () => {
    const inside = (land: THREE.Object3D) => hems(land).filter(({ edge }) => edge.every(({ x }) => x === 10)).map(({ edge }) => spots(edge).map(([, , z]) => z).sort((a, b) => a - b));
    expect(inside(all(piece(GRASS, 0, 10, 0, 20, 5), piece(ROCK, 10, 20, 0, 20, 5)))).toEqual([]);
    const cracked = all(piece(GRASS, 0, 10, 0, 20, 5), piece(ROCK, 10, 20, 0, 8, 5), piece(ROCK, 10, 20, 8, 20, 5));
    expect(inside(cracked)).toEqual([[0, 20], [0, 8], [8, 20]]);
  });

  it('close a crack from wherever one looks', () => {
    // the land to the east ends two centimetres lower, and one sees in between the two from there: low down, and from high up
    const [west, east] = [piece(ROCK, 0, 10, 0, 20, 5), piece(GRASS, 10, 20, 0, 20, 4.98)], behind = hemOf(all(west, east))!;
    west.updateMatrixWorld();
    const seen = (from: THREE.Vector3, through: THREE.Vector3, what: THREE.Object3D[]) => (
      new THREE.Raycaster(from, through.clone().sub(from).normalize()).intersectObjects(what).length > 0);
    for (const eye of [[19, 5.05, 3], [11, 5.3, 10], [14, 9, 18], [10.3, 30, 4]]) {
      for (const z of [1, 7.3, 19]) {
        const from = new THREE.Vector3(...eye), crack = new THREE.Vector3(10, 4.99, z);
        expect([seen(from, crack, [west]), seen(from, crack, [behind])], `${eye} ${z}`).toEqual([false, true]);
      }
    }
  });

  it('are as light as the land is where they hang, and wear the same spot of its picture all the way down', () => {
    const land = piece(ROCK, 0, 10, 0, 20, 5, 9), slanting = new THREE.Vector3(-0.4, 1, 0).normalize();
    for (const { at, up, picture, edge } of hems(land)) {
      for (const n of up) expect(n.distanceTo(slanting)).toBeLessThan(1e-6);
      const [p, q] = edge.map(({ x, z }) => [x / 8, z / 8]);
      expect(picture).toEqual([p, q, q, p]);
      expect(at).toHaveLength(4);
    }
    // (the original's land is two-sided, and some of it lies on its face)
    const turned = land.clone();
    turned.geometry = land.geometry.clone();
    turned.geometry.getAttribute('normal').applyMatrix4(new THREE.Matrix4().makeScale(-1, -1, -1));
    for (const { up } of hems(turned)) for (const n of up) expect(n.distanceTo(slanting)).toBeLessThan(1e-6);
  });

  it("wear the land's own materials, each hem that of its piece, and catch shadows", () => {
    const [grass, rock, more] = [piece(GRASS, 0, 10, 0, 20, 5), piece(ROCK, 10, 20, 0, 8, 5), piece(GRASS, 30, 40, 0, 20, 5)];
    more.material = grass.material;
    const land = all(grass, rock, more), mesh = hemOf(land)!;
    expect(mesh.material).toEqual([grass.material, rock.material]);
    expect([mesh.receiveShadow, mesh.castShadow]).toEqual([true, false]);
    const wide = (material: unknown) => spots(hems(land).filter(({ wears }) => wears === material).flatMap(({ edge }) => edge)).map(([x]) => x);
    expect([...new Set(wide(grass.material))].sort((a, b) => a - b)).toEqual([0, 10, 30, 40]);
    expect([...new Set(wide(rock.material))].sort((a, b) => a - b)).toEqual([10, 20]);
  });

  it("are the land's only: no brick, tree or water has one, and what has no edge has none", () => {
    for (const number of [1, 172, 199]) expect(hemOf(piece(number, 0, 10, 0, 20, 5)), `${number}`).toBeNull();
    expect(hemOf(new THREE.Group())).toBeNull();
    const ball = new THREE.Mesh(new THREE.TetrahedronGeometry(4), new THREE.MeshLambertMaterial({ name: pictureName(ROCK) }));
    expect(hemOf(ball)).toBeNull();
  });

  it('hang where the land is drawn, however that is set down', () => {
    const land = piece(GRASS, 0, 100, 0, 200, 50), holder = all(land);
    holder.position.set(-7, 1, 3);
    holder.rotation.y = Math.PI;
    holder.scale.setScalar(0.1);
    // ten metres by twenty, turned half round about (-7, 3): from -17 to -7 and from -17 to 3
    const box = new THREE.Box3().setFromPoints(hems(holder).flatMap(({ at }) => at));
    expect(spots([box.min, box.max])).toEqual([[-17.1, 5.5, -17.1], [-6.9, 6, 3.1]]);
    for (const { up } of hems(holder)) for (const n of up) expect(n.y).toBeCloseTo(1, 6);
  });

  it('hang straight down from the top and the foot of an upright cliff, which have no outwards to them', () => {
    const cliff = piece(ROCK, 0, 10, 0, 20, 5);
    cliff.geometry.rotateZ(Math.PI / 2); // (it stands along z now, ten metres high)
    const out = hems(cliff).map(({ edge, under }) => {
      const [[p, q], [r]] = [spots(edge), spots(under)];
      expect(r).toEqual([q[0], q[1] - 0.5, expect.any(Number)]);
      return [p[1] === q[1] ? `level at ${p[1]}` : `upright at ${p[2]}`, Math.round((r[2] - q[2]) * 1000) / 1000 + 0];
    });
    expect(Object.fromEntries(out)).toEqual({ 'level at 10': 0, 'level at 0': 0, 'upright at 0': -0.1, 'upright at 20': 0.1 });
  });
});

describe('the walls under a landscape that hovers', () => {
  /** a meadow 7 metres over what lies `below`, which goes on all round it */
  const meadow = (below: THREE.Object3D = piece(ROCK, -30, 40, -30, 50, 0), number = GRASS) => all(piece(number, 0, 10, 0, 20, 7), below);
  /** the triangles that are no hem's: a hem is as light as the land it hangs from */
  const walls = (land: THREE.Object3D) => hanging(land).filter(({ up }) => Math.abs(up[0].y) < 0.7);
  /** how far on from `eye` a line of sight that way first meets what hangs there; Infinity where it does not */
  const seen = (land: THREE.Object3D, eye: readonly number[], way: readonly number[]) => (
    new THREE.Raycaster(new THREE.Vector3(...eye), new THREE.Vector3(...way).normalize()).intersectObject(hemOf(land)!)[0]?.distance ?? Infinity);

  it('hide what is behind it from whoever stands at its foot, on every side, from its edge down into the land there', () => {
    const land = meadow();
    for (const up of [6.99, 6, 3.3, 0.5, 0.01]) {
      for (const along of [0.02, 3.7, 9.98]) {
        const [west, east, north, south] = [seen(land, [-5, up, along * 2], [1, 0, 0]), seen(land, [15, up, along * 2], [-1, 0, 0]),
          seen(land, [along, up, -5], [0, 0, 1]), seen(land, [along, up, 25], [0, 0, -1])];
        for (const far of [west, east, north, south]) expect(Math.abs(far - 5), `${up} up, ${along} along: ${far}`).toBeLessThanOrEqual(0.3001);
      }
    }
    const { min, max } = new THREE.Box3().setFromPoints(walls(land).flatMap(({ at }) => at));
    expect([min.y, max.y]).toEqual([expect.closeTo(-0.3, 5), 7]);
  });

  it('stand where the land beside an edge lies deeper than a hem hangs, as deep as it lies there, and nowhere else', () => {
    // south of the meadow it falls from the meadow's own height in the west to five metres under it in the east
    const low = (x: number) => 7 - x / 2, land = meadow(piece(ROCK, 0, 40, 20.01, 50, low(0), low(40)));
    const at = walls(land).flatMap((wall) => wall.at), feet = (x: number) => Math.min(...at.filter((p) => Math.abs(p.x - x) < 0.31).map(({ y }) => y));
    expect(new Set(at.map(({ z }) => Math.abs(z - 20) < 0.31))).toEqual(new Set([true])); // (none where there is no land at all)
    for (const x of [2, 4, 6, 8]) expect(feet(x), `at ${x}`).toBeCloseTo(low(x + 2) - 0.3, 5); // (as deep as it is at the next spot, for it falls)
    // and it begins where that does: here five metres farther east, and from there on it is two metres deep
    const later = walls(meadow(all(piece(ROCK, 0, 5, 20.01, 50, 6.8), piece(ROCK, 5, 40, 20.01, 50, 5)))).flatMap((wall) => wall.at);
    expect([Math.min(...later.map(({ x }) => x)), Math.max(...later.map(({ x }) => x))]).toEqual([4, 10]); // (at the last of its corners before)
    // where it lies as high, or a little lower, the hem is enough; and no wall hangs from land that ends beside a higher one
    const beside = (height: number) => walls(meadow(piece(ROCK, 0, 10, 20, 50, height))).length;
    expect([7.4, 7, 6.6].map(beside)).toEqual([0, 0, 0]);
    expect(beside(6.4)).toBeGreaterThan(0);
  });

  it('go down past a slit to the land on its other side, and not where there is none for two metres', () => {
    const beside = (away: number) => walls(all(piece(GRASS, 0, 10, 0, 20, 7), piece(ROCK, 10 + away, 40, 0, 20, 1))).flatMap(({ at }) => at);
    for (const away of [0.02, 0.2, 0.4, 0.9, 1.9]) {
      const at = beside(away);
      expect(new Set(at.map(({ x }) => Math.abs(x - 10) < 0.31)), `${away}`).toEqual(new Set([true]));
      expect(Math.min(...at.map(({ y }) => y))).toBeCloseTo(0.7, 5);
    }
    expect(beside(2.2)).toEqual([]);
  });

  it.each([
    ['grass, on a bank of stones, where the landscape has one', GRASS, [BANK, ROCK], BANK],
    ['sand, on the same', SAND, [BANK, ROCK], BANK],
    ['grass, on earth where it has none', GRASS, [MOSS, ROCK], ROCK],
    ['grass, on more of the same where it has neither', GRASS, [GRASS], GRASS],
    ['rock, on rock of its own', MOSS, [BANK, ROCK], MOSS],
  ])('hold up %s', (_, number, others, wears) => {
    const [below, ...more] = others.map((other, i) => piece(other, -30 + 100 * i, 40 + 100 * i, -30, 50, 0));
    const found = walls(all(meadow(below, number), ...more));
    expect(found.length).toBeGreaterThan(50);
    expect(new Set(found.map((wall) => wall.wears.name))).toEqual(new Set([pictureName(wears)]));
  });

  it('have their picture upright, from its top at the edge down, and as wide as it is on the original\'s banks', () => {
    for (const [number, wide] of [[BANK, 16], [ROCK, 60]]) {
      const found = walls(all(piece(GRASS, 0, 10, 0, 20, 7), piece(number, -30, 40, -30, 50, 0)));
      for (const { at, picture, up } of found) {
        const across = Math.abs(up[0].x) > Math.abs(up[0].z) ? 'z' : 'x';
        expect(picture).toEqual(at.map((p) => [expect.closeTo(p[across] / wide, 5), expect.closeTo((7 - p.y) / wide, 5)]));
      }
    }
  });

  it('are uneven as rock is, but straight at the ends of an edge, where the next one goes on; and always the same', () => {
    const found = walls(meadow()).flatMap(({ at }) => at), south = found.filter(({ z, x }) => z > 19 && x > 0.4 && x < 9.6 && z > 19.6);
    const out = [...new Set(south.filter(({ y }) => y < 6.9).map(({ z }) => Math.round((z - 20) * 1e4) / 1e4))];
    expect(out.length).toBeGreaterThan(12);
    expect([Math.min(...out) < -0.1, Math.max(...out) > 0.1, Math.min(...out) >= -0.3, Math.max(...out) <= 0.3]).toEqual([true, true, true, true]);
    // from its top on: that is the edge itself, or one saw through between the two
    expect(new Set(found.filter(({ y }) => y > 6.999).map(({ x, z }) => x === 0 || x === 10 || z === 0 || z === 20))).toEqual(new Set([true]));
    for (const [x, z] of [[0, 0], [10, 0], [10, 20], [0, 20]]) {
      const heights = found.filter((p) => Math.hypot(p.x - x, p.z - z) < 1e-6).map(({ y }) => Math.round(y * 1e3));
      expect(new Set(heights).size, `${x}, ${z}`).toBe(5); // (its four rows)
    }
    expect(walls(meadow()).map(({ at }) => spots(at))).toEqual(walls(meadow()).map(({ at }) => spots(at)));
  });

  it('look outwards, and take the light as they stand', () => {
    for (const { at: [p, q, r], up } of walls(meadow())) {
      const middle = p.clone().add(q).add(r).divideScalar(3), out = new THREE.Vector3(middle.x - 5, 0, middle.z - 10);
      const across = new THREE.Vector3().crossVectors(q.clone().sub(p), r.clone().sub(p)).normalize();
      expect(new Set(up.map((n) => n.distanceTo(across) < 1e-5))).toEqual(new Set([true]));
      expect(across.dot(out)).toBeGreaterThan(0);
    }
  });
});
