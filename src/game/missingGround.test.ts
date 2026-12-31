import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { materialsOf, meshesOf } from '@/lib/meshesOf';
import { pictureName } from '@/lib/modelPictures';
import { slope } from '@/testing/ground';
import { indexGround } from './groundIndex';
import { missingGround } from './missingGround';

const GRASS = 184, ROCK = 186, OTHER_ROCK = 185, SNOW = 188, BRICK = 1;

/** land in the picture `number`, as slope() lays it: from x0 to x1 and z0 to z1, y0 high along its west side, y1 along its east */
function land(number: number, ...as: Parameters<typeof slope>): THREE.Mesh {
  const mesh = slope(...as);
  mesh.material = new THREE.MeshLambertMaterial({ name: pictureName(number) });
  return mesh;
}
const all = (...of: THREE.Object3D[]) => new THREE.Group().add(...of);
/** Land from -60 to 60 each way with a hole in it from -20.4 to 20.7 and from -15.3 to 15.9: `west` high on its west side,
 *  `east` high on its east side, and sloping from the one to the other along the two between. */
const RIM = { west: -20.4, east: 20.7, north: -15.3, south: 15.9 };
const withHole = (west: number, east: number, number = GRASS) => all(
  land(number, -60, RIM.west, -60, 60, west), land(number, RIM.east, 60, -60, 60, east),
  land(number, RIM.west, RIM.east, -60, RIM.north, west, east), land(number, RIM.west, RIM.east, RIM.south, 60, west, east),
);
/** as far as it goes round the land, which lies about its middle: a whole number of its squares, 8 m each */
const LOT = { halfX: 120, halfZ: 112 };
const from = (first: number, last: number, step: number) => Array.from({ length: Math.floor((last - first) / step) + 1 }, (_, i) => first + i * step);

/** the triangles that `mesh` has between these: what each wears, how much it goes up for a metre across, its corners, and
 *  which spot of its picture is at each of them */
function facets({ geometry: { index, groups, attributes: { position, uv } }, material }: THREE.Mesh, [x0, x1]: [number, number], [z0, z1]: [number, number]) {
  return groups.flatMap(({ start, count, materialIndex }) => Array.from({ length: count / 3 }, (_, t) => {
    const of = [0, 1, 2].map((i) => index!.getX(start + 3 * t + i)), at = of.map((i) => new THREE.Vector3().fromBufferAttribute(position, i));
    const { x, y, z } = new THREE.Vector3().crossVectors(at[1].clone().sub(at[0]), at[2].clone().sub(at[0]));
    return { wears: (material as THREE.Material[])[materialIndex!], up: Math.hypot(x, z) / Math.abs(y), at, picture: of.map((i) => [uv.getX(i), uv.getY(i)]) };
  })).filter(({ at }) => at.every(({ x, z }) => x > x0 && x < x1 && z > z0 && z < z1));
}

describe('the ground that a landscape leaves out', () => {
  it('is a floor to every hole in it, level where all of the rim is', () => {
    const made = indexGround(missingGround(withHole(5, 5), LOT)!);
    for (const x of from(-20.3, 20.6, 0.7)) {
      for (const z of from(-15.2, 15.8, 0.7)) {
        const y = made.heightAt(x, z), inACorner = Math.min(x + 20.4, 20.7 - x) < 2 && Math.min(z + 15.3, 15.9 - z) < 2;
        // (a finger's breadth under the rims; in a corner it dips on its way under the land)
        if (inACorner) expect([y! > 4.88, y! < 4.99], `${x}, ${z}`).toEqual([true, true]);
        else expect(y, `${x}, ${z}`).toBeCloseTo(4.98, 6);
      }
    }
  });

  it('goes smoothly from a low rim to a high one, and is nowhere lower or higher than those', () => {
    const made = indexGround(missingGround(withHole(3, 9), LOT)!);
    for (const z of [-14, 0.3, 14]) {
      const along = from(-20, 20.5, 0.9).map((x) => made.heightAt(x, z)!);
      expect(along).toEqual([...along].sort((a, b) => a - b));
      expect([along[0], along.at(-1)]).toEqual([expect.closeTo(3, 0), expect.closeTo(9, 0)]);
      expect(Math.min(...along)).toBeGreaterThan(2.97);
      expect(Math.max(...along)).toBeLessThan(9);
      const steps = along.slice(1).map((y, i) => y - along[i]);
      expect(Math.max(...steps)).toBeLessThan(0.4); // 6 m in 41, and nowhere a step of it at once
    }
  });

  it('and a meadow all round it, to the edge of its lot, where it comes down to nothing and is level', () => {
    const made = indexGround(missingGround(withHole(3, 9), LOT)!), { minX, maxX, minZ, maxZ } = made.bounds!;
    expect([minX, maxX, minZ, maxZ]).toEqual([-120, 120, -112, 112]);
    const edge = [...from(minX, maxX, 5).flatMap((x) => [[x, minZ], [x, maxZ]]), ...from(minZ, maxZ, 5).flatMap((z) => [[minX, z], [maxX, z]])];
    expect(edge.map(([x, z]) => made.heightAt(x, z))).toEqual(edge.map(() => expect.closeTo(0, 5)));
    // (no crease is seen all round it: a step in from the edge it has hardly begun to rise)
    for (const [x, z] of [[minX + 8, 0], [maxX - 8, 0], [0, minZ + 8], [0, maxZ - 8]]) expect(made.heightAt(x, z)).toBeLessThan(0.3);
    // and it never goes down on its way up to the land, nor up a wall
    for (const along of [from(-119, -61, 2).map((x) => [x, 0]), from(-111, -61, 2).map((z) => [0, z])]) {
      const ys = along.map(([x, z]) => made.heightAt(x, z)!);
      expect(ys).toEqual([...ys].sort((p, q) => p - q));
      expect(Math.max(...ys.slice(1).map((y, i) => y - ys[i]))).toBeLessThan(1);
    }
  });

  it('leaves no spot without ground there, however the holes lie', () => {
    // two islands that touch at a corner, one with a bay in it and a hole shut in by a strip half a metre wide, all aslant
    const isles = all(
      land(GRASS, -40, 0, -40, 0, 0, 6), land(ROCK, 0, 40, 0, 40, 6, 2), land(GRASS, -40, -10, 0, 6.5, 0, 3),
      land(ROCK, -30, -29.5, 6, 30, 1), land(ROCK, -30, 0.2, 29.6, 30, 1, 5),
    );
    isles.rotation.y = 0.3;
    isles.position.set(0.4, 2, 0.9);
    isles.updateMatrixWorld(true);
    const made = missingGround(isles, LOT)!, { minX, maxX, minZ, maxZ } = indexGround(made).bounds!, ground = indexGround(all(isles.clone(), made));
    const bare = from(minX, maxX, 0.9).flatMap((x) => from(minZ, maxZ, 0.9).filter((z) => ground.heightAt(x, z) === null).map((z) => [x, z]));
    expect(bare).toEqual([]);
  });

  it('and to one that is no wider than a step, wherever in its squares it lies', () => {
    for (const [x, z] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const [west, east, north, south] = [x - 0.6, x + 0.6, z - 0.6, z + 0.6];
      const G = all(land(GRASS, -20, west, -20, 20, 5), land(GRASS, east, 20, -20, 20, 5), land(GRASS, west, east, -20, north, 5), land(GRASS, west, east, south, 20, 5));
      const made = indexGround(missingGround(G, LOT)!);
      const bare = from(west, east, 0.1).flatMap((at) => from(north, south, 0.1).filter((to) => made.heightAt(at, to) === null));
      expect(bare, `round ${x}, ${z}`).toEqual([]);
    }
  });

  it('goes on a little way under the land, and nothing of it shows through that', () => {
    const G = withHole(4, 6), is = indexGround(G), made = indexGround(missingGround(G, LOT)!);
    const over = { hole: [] as number[], outside: [] as number[] };
    for (const x of from(-60, 60, 0.45)) {
      for (const z of from(-60, 60, 0.45)) {
        const [land, under] = [is.heightAt(x, z), made.heightAt(x, z)];
        if (land !== null && under !== null) over[Math.max(Math.abs(x), Math.abs(z)) < 40 ? 'hole' : 'outside'].push(under - land);
      }
    }
    expect([over.hole.length > 100, over.outside.length > 100]).toEqual([true, true]);
    expect(Math.max(...over.hole)).toBeLessThan(0);
    expect(Math.max(...over.outside)).toBeLessThan(0.25); // (its squares are wide there, and one runs over a corner of the land)
  });

  it('is of the landscape\'s own grass, and of snow where it has none; and none can be made where it has neither', () => {
    const worn = (landscape: THREE.Object3D) => { const made = missingGround(landscape, LOT); return made && materialsOf(made).map(({ name }) => name); };
    const rock = () => land(ROCK, 60, 90, -60, 60, 5);
    expect(worn(all(rock(), withHole(5, 5, SNOW), withHole(5, 5)))).toEqual(['tex184']);
    expect(worn(all(rock(), withHole(5, 5, SNOW)))).toEqual(['tex188']);
    expect(worn(withHole(5, 5, ROCK))).toBeNull();
    const G = withHole(5, 5), made = missingGround(G, LOT)!;
    expect(materialsOf(made)).toEqual([(G.children[0] as THREE.Mesh).material]); // (one and the same, so it is drawn no differently)
    expect(materialsOf(made)[0]).toBe((G.children[0] as THREE.Mesh).material);
    expect([made.receiveShadow, made.castShadow]).toEqual([true, false]);
  });

  it('is rock in a slit up the side of a mountain, where grass would be a bright stripe', () => {
    // a meadow, and a mountain that goes up three metres for two across, to a level top, in two pieces with three metres between them
    const G = all(land(GRASS, -40, 0, -40, 40, 0), land(ROCK, 0, 40, -40, -1.4, 0, 60), land(ROCK, 0, 40, 1.7, 40, 0, 60), land(ROCK, 40, 50, -40, 40, 60));
    const slit = facets(missingGround(G, LOT)!, [2, 38], [-1.5, 1.8]);
    expect(slit.length).toBeGreaterThan(30);
    expect(new Set(slit.map(({ wears }) => wears.name))).toEqual(new Set(['tex186']));
    expect(Math.min(...slit.map(({ up }) => up))).toBeGreaterThan(1.4); // (it goes up as the mountain does)
    expect(Math.max(...slit.map(({ up }) => up))).toBeLessThan(1.7);
  });

  it.each([
    ['the rock it hangs from', ROCK, GRASS, 'tex186'],
    ['the rock at its foot, if there is none above', GRASS, ROCK, 'tex186'],
    ['of two that above', ROCK, OTHER_ROCK, 'tex186'],
    ['snow, which is as good', SNOW, ROCK, 'tex188'],
    ['the rock below what somebody built', BRICK, ROCK, 'tex186'],
    ['grass between two meadows', GRASS, GRASS, 'tex184'],
    ['and grass at the foot of a wall', BRICK, GRASS, 'tex184'],
  ])('wears on a slope as steep as a hill\'s side, all the way up: %s', (_, above, below, wears) => {
    // thirty metres up in twelve, between two strips of meadow that go up beside it
    const slopes = (up: number) => all(
      land(above, 12, 50, -40, 40, up), land(below, -40, 0, -40, 40, 0), land(GRASS, 0, 12, -40, -30, 0, up), land(GRASS, 0, 12, 30, 40, 0, up),
    );
    const steep = facets(missingGround(slopes(30), LOT)!, [-0.1, 12.1], [-12, 12]); // (from rim to rim)
    expect(steep.length).toBeGreaterThan(100);
    expect(new Set(steep.map((facet) => facet.wears.name))).toEqual(new Set([wears]));
    // and grass on one that somebody can walk up with ease
    const gentle = facets(missingGround(slopes(9), LOT)!, [0, 12], [-12, 12]);
    expect(new Set(gentle.map((facet) => facet.wears.name))).toEqual(new Set(['tex184']));
  });

  it('goes over from grass to rock in a smooth line, right where it gets that steep, and not from square to square', () => {
    // twelve metres across, level in the north, and forty metres up in the south
    const mountain = land(ROCK, -40, 40, -50, -12, 0, 40);
    mountain.rotation.y = -Math.PI / 2; // (its west side is its north side then, 12 metres east of the meadow)
    const { geometry: { index, groups, attributes: { position } } } = missingGround(all(
      mountain, land(GRASS, -50, 0, -60, 60, 0), land(GRASS, 0, 50, -60, -40, 0), land(GRASS, 0, 12, 40, 60, 0, 40),
    ), LOT)!;
    expect(groups).toHaveLength(2);
    /** the sides of the triangles that wear the one of them, by where they are, and how long they are */
    const [grass, rock] = groups.map(({ start, count }) => new Map(Array.from({ length: count }, (_, i) => {
      const ends = [i, i - (i % 3) + ((i + 1) % 3)].map((k) => new THREE.Vector3().fromBufferAttribute(position, index!.getX(start + k)));
      return [ends.map((p) => p.toArray().map((n) => n.toFixed(3)).join(' ')).sort().join(), ends] as const;
    })));
    // out in the middle, for at the rims it runs along those
    const line = [...rock].filter(([side]) => grass.has(side)).map(([, ends]) => ends).filter((ends) => ends.every(({ x, z }) => x > 2.5 && x < 9.5 && Math.abs(z) < 39));
    expect(line.reduce((sum, [p, q]) => sum + Math.abs(p.x - q.x), 0)).toBeGreaterThan(5);
    // it goes from one side of a square to another, about where the mountain is twelve metres high, twelve metres away
    const isCorner = ({ x, z }: THREE.Vector3) => [x, z].every((n) => Math.abs(n - Math.round(n)) < 1e-4);
    expect(line.flat().filter(isCorner)).toEqual([]);
    for (const { z } of line.flat()) expect(Math.abs(z + 14)).toBeLessThan(3);
  });

  it('has the rock\'s picture lie as on the mountains: upright, whichever way that side looks, and as wide', () => {
    for (const [turn, across] of [[0, 'z'], [Math.PI / 2, 'x']] as const) {
      const G = all(land(ROCK, 12, 50, -40, 40, 30), land(GRASS, -40, 0, -40, 40, 0), land(GRASS, 0, 12, -40, -30, 0, 30), land(GRASS, 0, 12, 30, 40, 0, 30));
      G.rotation.y = turn;
      G.updateMatrixWorld(true);
      const steep = facets(missingGround(G, LOT)!, [-12, 12], [-12, 12]).filter(({ up, at }) => up > 1 && at.every(({ y }) => y > 1));
      expect(steep.length).toBeGreaterThan(50);
      for (const { at, picture } of steep) {
        expect(picture).toEqual(at.map((p) => [expect.closeTo(p[across] / 178, 4), expect.closeTo(p.y / 178, 4)]));
      }
    }
  });

  it('leaves the landscape\'s own rock before its own where the two all but lie in one: else they show in stripes', () => {
    const G = all(land(ROCK, 12, 50, -40, 40, 30), land(GRASS, -40, 0, -40, 40, 0), land(GRASS, 0, 12, -40, -30, 0, 30), land(GRASS, 0, 12, 30, 40, 0, 30));
    const [grass, rock, ...more] = materialsOf(missingGround(G, LOT)!) as THREE.MeshLambertMaterial[], [theirs, theirGrass] = meshesOf(G).flatMap(materialsOf) as THREE.MeshLambertMaterial[];
    expect(more).toEqual([]);
    expect(grass).toBe(theirGrass);
    expect([rock.polygonOffset, rock.polygonOffsetFactor > 0, rock.polygonOffsetUnits > 0]).toEqual([true, true, true]);
    expect([rock === theirs, theirs.polygonOffset, rock.map === theirs.map]).toEqual([false, false, true]);
  });

  it('has its picture lie as wide on it everywhere: a hundred metres from side to side', () => {
    const { geometry: { attributes: { position, uv } } } = missingGround(withHole(3, 9), LOT)!;
    for (let i = 0; i < position.count; i++) {
      expect([uv.getX(i), uv.getY(i)]).toEqual([expect.closeTo(position.getX(i) / 100, 4), expect.closeTo(position.getZ(i) / 100, 4)]);
    }
  });
});
