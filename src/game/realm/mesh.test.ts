import { describe, expect, it } from 'vitest';
import { CELL, countryY, isOpen, PIECE, PIECES, REACH, WATER } from './country';
import { groundOf, roadOf, seaRound, waterOf, type Drawn } from './mesh';
import { boxOf, LOTS } from './plan';
import { ROADS } from './lines.data';

/** which piece of the lattice a spot is in */
const pieceAt = (x: number, z: number): [number, number] => [Math.floor((x - REACH.x0) / CELL / PIECE), Math.floor((z - REACH.z0) / CELL / PIECE)];
const triangles = ({ index, position }: Drawn) => Array.from({ length: index.length / 3 }, (_, t) => [0, 1, 2].map((k) => position.slice(index[t * 3 + k] * 3, index[t * 3 + k] * 3 + 3)));
/** how large a triangle is as seen from above, and more than 0 if it looks up */
const shown = ([a, b, c]: number[][]) => ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])) / 2;
const area = (of: Drawn) => triangles(of).reduce((sum, t) => sum + shown(t), 0);

describe('the ground that is drawn of the open country', () => {
  it('is what one stands on, looks up, and is all there, in every size of its squares', () => {
    const [px, pz] = pieceAt(560, -300);
    for (const step of [1, 2, 4] as const) {
      const ground = groundOf(px, pz, step)!;
      for (const [x, y, z] of triangles(ground).filter((t) => shown(t) > 0).flat()) expect(y).toBeCloseTo(countryY(x, z), 4);
      expect(triangles(ground).every((t) => shown(t) > -1e-9)).toBe(true);
      expect(ground.position.length / 3).toBe(ground.soil.length / 4);
    }
    // (no place reaches into this one)
    const far = pieceAt(-500, -100), all = (PIECE * CELL) ** 2;
    expect([1, 2, 4].map((step) => area(groundOf(...far, step as 1)!))).toEqual([all, all, all].map((v) => expect.closeTo(v, 0)));
    expect([1, 2, 4].map((step) => triangles(groundOf(...far, step as 1)!).filter((t) => shown(t) > 0).length)).toEqual([8192, 2048, 512]);
  });

  it('leaves out the square of each place, to the very edge of it, however large its own are', () => {
    const { x0, x1, z0, z1 } = boxOf(LOTS['template-01']);
    for (const step of [1, 2, 4] as const) {
      const ground = groundOf(...pieceAt(x0 + 2, z1 - 2), step)!;
      for (const t of triangles(ground).filter((it) => shown(it) > 0)) {
        const [x, z] = [0, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);
        expect(x > x0 && x < x1 && z > z0 && z < z1, `${x}, ${z}`).toBe(false);
      }
      expect(area(ground)).toBe(area(groundOf(...pieceAt(x0 + 2, z1 - 2), 1)!));
    }
    expect(groundOf(...pieceAt(972, -904), 1)).toBeNull();
    expect(groundOf(0, 0, 4)).toBeNull(); // (out at sea)
  });

  it('is not much for the graphics card, all told', () => {
    let far = 0;
    for (let i = 0; i < PIECES.x; i++) for (let j = 0; j < PIECES.z; j++) far += (groundOf(i, j, 4)?.index.length ?? 0) / 3;
    expect(far).toBeLessThan(90_000);
  });
});

describe('the water that is drawn', () => {
  it('lies wherever the ground is lower than it is, and is of a few large pieces', () => {
    const [px, pz] = pieceAt(380, -300), river = waterOf(px, pz)!, under = triangles(river);
    const covers = (x: number, z: number) => under.some((t) => { const [a, , b, , , c] = [t[0][0], 0, t[1][0], 0, 0, t[2][0]]; return Math.min(a, b, c) <= x && Math.max(a, b, c) >= x && Math.min(...t.map((p) => p[2])) <= z && Math.max(...t.map((p) => p[2])) >= z; });
    for (let i = 0; i < 400; i++) {
      const [x, z] = [REACH.x0 + (px + (i % 20) / 20) * PIECE * CELL, REACH.z0 + (pz + Math.floor(i / 20) / 20) * PIECE * CELL];
      if (isOpen(x, z) && countryY(x, z) < WATER) expect(covers(x, z)).toBe(true);
    }
    expect(triangles(waterOf(0, 0)!)).toHaveLength(2);
    expect(waterOf(...pieceAt(-500, -100))).toBeNull();
    expect(triangles(seaRound(3000)).every((t) => shown(t) > 0)).toBe(true);
  });
});

describe('a road as it is drawn', () => {
  it('lies just over the ground it goes on, and looks up', () => {
    const road = roadOf(ROADS[3], 3, countryY);
    for (const [x, y, z] of triangles(road).flat()) {
      expect(y - countryY(x, z)).toBeGreaterThan(0.05 - 1e-6);
      expect(y - countryY(x, z)).toBeLessThan(0.12);
    }
    expect(triangles(road).every((t) => shown(t) > -0.2)).toBe(true);
    // and nowhere does the ground come up through it
    for (const t of triangles(road)) {
      const [x, y, z] = [0, 1, 2].map((k) => (t[0][k] + t[1][k] + t[2][k]) / 3);
      expect(y - countryY(x, z)).toBeGreaterThan(-0.02);
    }
  });

  it('goes over a fold in the ground, and is lost in the grass at its sides, and at its end if it ends there', () => {
    const line = [[0, 0], [16, 0]] as const, ridge = (x: number) => Math.max(0, 0.24 - Math.abs(x - 8.7) * 0.4), all = roadOf(line, 3, ridge, true);
    for (const t of triangles(all)) {
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) expect((t[a][1] + t[b][1]) / 2 - ridge((t[a][0] + t[b][0]) / 2)).toBeGreaterThan(0.05 - 1e-9);
    }
    const much = (road: ReturnType<typeof roadOf>, row: number) => Array.from({ length: 7 }, (_, i) => road.color[(row * 7 + i) * 4 + 3]);
    expect([much(all, 0), much(all, 10)]).toEqual([[0, 1, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, 0, 0]]);
    expect(much(roadOf(line, 3, ridge), 10)).toEqual([0, 1, 1, 1, 1, 1, 0]);
  });
});
