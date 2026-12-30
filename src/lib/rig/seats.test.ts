// The seats of the jewels in a weapon: enough of them in every shape, each stone well set in the metal, and as large as it is
// finely cut.
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { everyDesign, mouldOf, seatsIn } from '@/game/crafting/designs';
import { WEAPON_SLOTS } from '@/game/data/weapons';
import { hasFile, loadGlb } from '@/testing/assets';
import { meshesOf } from '../meshesOf';
import { UNIT } from '../scale';
import { loadMould, type Mould } from './moulds';
import { loadSet, roundSeats, SEATS, STONE, type FILLS } from './seats';

const MOULDS = Object.keys(SEATS) as Mould[];

describe('the seats', () => {
  it('are as many as any weapon has room for jewels', () => {
    const most = new Map<Mould, number>();
    for (const design of WEAPON_SLOTS.flatMap((kind) => [...everyDesign(kind)])) most.set(mouldOf(design), Math.max(most.get(mouldOf(design)) ?? 0, seatsIn(design)));
    expect(Object.fromEntries(MOULDS.map((mould) => [mould, SEATS[mould]!.length]))).toEqual(Object.fromEntries(most));
  });

  it('are seen from both sides of a weapon: a stone on each, or one on top', () => {
    for (const mould of MOULDS) for (const seat of SEATS[mould]!) {
      const ways = seat.map(({ out }) => out.join(' '));
      if (ways.every((way) => way === '0 1 0')) continue;
      expect(seat.length % 2).toBe(0);
      expect(new Set(ways).size).toBe(2);
      for (const { at, out } of seat) expect(seat.some((other) => other.out.every((n, i) => n === -out[i]) && at.every((n, i) => other.at[i] === (out[i] ? -n : n)))).toBe(true);
    }
  });
});

describe('a jewel in its seat', () => {
  /** the original's stone, as far as its measures go: a point, an edge a stud wide, and a thin end */
  const stone = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1, 0], [4, -7.4], [0, -8.8]].map(([x, y]) => new THREE.Vector2(x, y)), 8).translate(4, 0, 4));
  const file = vi.spyOn(THREE.Loader.prototype, 'loadAsync');
  let loadSet: typeof import('./seats').loadSet;
  beforeEach(async () => {
    file.mockResolvedValue({ scene: new THREE.Group().add(stone) } as never);
    vi.resetModules(); // (what was loaded once is kept)
    ({ loadSet } = await import('./seats'));
  });
  afterEach(() => { file.mockReset(); });
  const boxOf = (thing: THREE.Mesh) => { thing.geometry.computeBoundingBox(); return thing.geometry.boundingBox!; };
  const RUBY = { mould: 'halberd', seat: 1, cut: 'clear', colour: '#f01030' } as const;

  it('is asked for again when the file did not come', async () => {
    file.mockRejectedValueOnce(new Error('no connection'));
    await expect(loadSet(RUBY)).rejects.toThrow('no connection');
    expect((await loadSet(RUBY)).geometry.getAttribute('position').count).toBeGreaterThan(0);
  });

  it('is the wider the finer it is cut, stands out of the metal on both faces, and has next to nothing of its thin end', async () => {
    const [{ at: [out, up], wide }] = SEATS.sword![0], said: number[][] = [];
    for (const cut of ['flawed', 'clear', 'perfect'] as const) {
      const set = await loadSet({ mould: 'sword', seat: 0, cut, colour: '#f01030' }), { min, max } = boxOf(set), corners = set.geometry.getAttribute('position');
      const deep = Array.from({ length: corners.count }, (_, i) => corners.getX(i)).filter((x) => x > 0).reduce((least, x) => Math.min(least, x), Infinity);
      expect([(max.y + min.y) / 2 / UNIT, min.x]).toEqual([expect.closeTo(up, 4), expect.closeTo(-max.x, 6)]);
      said.push([(max.y - min.y) / UNIT / wide, (max.x / UNIT - out) / wide, (out - deep / UNIT) / wide].map((n) => +n.toFixed(3)));
    }
    // (how wide, how far out and how far in, for a seat as wide as 1)
    expect(said).toEqual([[0.8, 0.175, 0.074], [0.9, 0.197, 0.083], [1, 0.219, 0.093]]);
  });

  it('is one shape for everybody who has it there, and one stuff for all of its colour', async () => {
    const [one, same, other, blue, sword] = await Promise.all([RUBY, RUBY, { ...RUBY, seat: 0 }, { ...RUBY, colour: '#1c58ff' }, { ...RUBY, mould: 'spear' as const }].map(loadSet));
    expect(same).not.toBe(one); // (a thing has one place in the scene)
    expect([same.geometry, same.material, other.material, blue.geometry]).toEqual([one.geometry, one.material, one.material, one.geometry]);
    expect([other.geometry, sword.geometry].includes(one.geometry)).toBe(false);
    expect([one, blue].map(({ material }) => (material as THREE.MeshStandardMaterial).color.getHexString())).toEqual(['f01030', '1c58ff']);
    expect(boxOf(sword).max.y).toBeCloseTo((34.6 + 1.1 * 0.9) * UNIT, 5);
  });
});

it('one sees where the jewels of a weapon are, and no more than that', () => {
  const tall = (mould: Mould, many: number) => { const { min, max } = roundSeats(mould, many); return [min.y, max.y].map((y) => +(y / UNIT).toFixed(3)); };
  expect([tall('bow', 1), tall('bow', 3), tall('sword', 1), tall('halberd', 2)]).toEqual([[4.4, 12.4], [-17.4, 25.4], [0, 8], [38.4, 46.4]]);
});

describe.skipIf(!hasFile(STONE.url) || !hasFile('/assets/minifigs/minifigkingleo01.obj'))("on the original's own things (this machine only)", () => {
  /** each corner of a stone as it is drawn: how far before the seat it is, and where the faces of the thing are there, before it and
   *  behind; the seat's own middle first */
  async function lies(mould: Mould, seat: number, cut: keyof typeof FILLS) {
    const thing = await loadMould({ mould }), ray = new THREE.Raycaster(), spots = new Map<string, { out: number; face: number; back: number }>();
    thing.updateMatrixWorld();
    const { geometry } = await loadSet({ mould, seat, cut, colour: '#f01030' }), corners = geometry.getAttribute('position'), stones = SEATS[mould]![seat];
    const each = corners.count / stones.length;
    return stones.map(({ at, out }, n) => {
      const middle = new THREE.Vector3(...at), way = new THREE.Vector3(...out), corner = new THREE.Vector3();
      const faceAt = (from: THREE.Vector3, side: number) => {
        ray.set(from.clone().addScaledVector(way, side * 40).multiplyScalar(UNIT), way.clone().multiplyScalar(-side));
        const [hit] = ray.intersectObject(thing);
        return hit ? side * (40 - hit.distance / UNIT) : -side * Infinity;
      };
      spots.clear();
      for (let i = n * each; i < (n + 1) * each; i++) {
        corner.fromBufferAttribute(corners, i).divideScalar(UNIT);
        const before = corner.clone().sub(middle).dot(way), on = corner.clone().addScaledVector(way, -before);
        spots.set(corner.toArray().map((x) => x.toFixed(3)).join(' '), { out: before, face: faceAt(on, 1), back: faceAt(on, -1) });
      }
      return { middle: faceAt(middle, 1), corners: [...spots.values()] };
    });
  }

  it('the stone is as wide as is said, and widest where it is, and ends in a point', async () => {
    const [{ geometry }] = meshesOf(await loadGlb(STONE.url)), corners = geometry.getAttribute('position');
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!, all = Array.from({ length: corners.count }, (_, i) => i);
    expect([min.x, max.x, min.z, max.z].map((n) => Math.round(n * 10) / 10 + 0)).toEqual([0, STONE.wide, 0, STONE.wide]);
    for (const i of all) if (Math.abs(corners.getX(i) - min.x) < 1e-3) expect(corners.getY(i)).toBeCloseTo(STONE.edge, 1);
    for (const i of all) if (corners.getY(i) < min.y + 0.1) expect([corners.getX(i), corners.getZ(i)]).toEqual([expect.closeTo(4, 2), expect.closeTo(4, 2)]);
  });

  it('none stands off the thing, is lost in it, or comes out on its other side', async () => {
    const off: string[] = [];
    for (const mould of MOULDS) for (const seat of SEATS[mould]!.keys()) for (const cut of ['flawed', 'clear', 'perfect'] as const) {
      for (const { middle, corners } of await lies(mould, seat, cut)) {
        const edge = corners.filter(({ out }) => Math.abs(out) < 0.02), point = Math.max(...corners.map(({ out }) => out));
        const [gap, sunk, through] = [Math.max(...edge.map(({ face }) => -face)), Math.max(...edge.map(({ face }) => face)), Math.min(...corners.map(({ out, back }) => out - back))];
        if (edge.length < 8 || gap > 0.45 || sunk > 0.2 || point - middle < 0.15 || through < 0) {
          off.push(`${mould} ${seat} ${cut}: ${gap.toFixed(2)} off at its edge, ${sunk.toFixed(2)} under, stands out ${(point - middle).toFixed(2)}, ${through.toFixed(2)} left behind it`);
        }
      }
    }
    expect(off).toEqual([]);
  }, 60_000);

  it('and none reaches into another', async () => {
    for (const mould of MOULDS) {
      const boxes = (await Promise.all(SEATS[mould]!.map((_, seat) => loadSet({ mould, seat, cut: 'perfect', colour: '#f01030' })))).flatMap(({ geometry }, seat) => {
        const corners = geometry.getAttribute('position'), many = SEATS[mould]![seat].length, each = corners.count / many;
        return Array.from({ length: many }, (_, n) => new THREE.Box3().setFromPoints(Array.from({ length: each }, (_, i) => new THREE.Vector3().fromBufferAttribute(corners, n * each + i))));
      });
      boxes.forEach((box, i) => { for (const other of boxes.slice(i + 1)) expect([mould, box.intersectsBox(other)]).toEqual([mould, false]); });
    }
  });
});
