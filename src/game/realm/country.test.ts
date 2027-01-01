import { describe, expect, it } from 'vitest';
import { CELL, countryMeets, countryY, FORDS, isOpen, isTooDeep, PIECE, pieceOf, PIECES, REACH, riverFar, roadFar, shoreAt, soilAt, WADE, WATER } from './country';
import { GATES, ISLE, RIVER, ROADS, SHORE } from './lines.data';
import { alongLine, longOf } from './lines';
import { boxOf, depthIn, farFrom, HOME_REACH, isWild, LOTS } from './plan';

/** every so many metres of a line */
const along = (line: (typeof ROADS)[number], every: number) => Array.from({ length: Math.floor(longOf(line) / every) }, (_, i) => alongLine(line, i * every));

describe('the open country', () => {
  it('is level where it meets the homestead and the square of each place that has a land of its own, to within a step of a foot', () => {
    const edges = [{ x0: -HOME_REACH, x1: HOME_REACH, z0: -HOME_REACH, z1: HOME_REACH }, ...Object.entries(LOTS).filter(([place]) => !isWild(place)).map(([, it]) => boxOf(it))];
    for (const { x0, x1, z0, z1 } of edges) for (let t = 0; t <= 1; t += 0.01) {
      for (const [x, z] of [[x0, z0 + t * (z1 - z0)], [x1, z0 + t * (z1 - z0)], [x0 + t * (x1 - x0), z0], [x0 + t * (x1 - x0), z1]]) expect(Math.abs(countryY(x, z)), `${x}, ${z}`).toBeLessThan(0.01);
    }
  });

  it('is steep nowhere: one walks and rides over all of it', () => {
    let steepest = 0, highest = 0;
    for (let px = 0; px < PIECES.x; px += 1) for (let pz = px % 3; pz < PIECES.z; pz += 3) {
      const y = pieceOf(px, pz), row = PIECE + 1;
      for (let i = 0; i < y.length - row; i++) {
        highest = Math.max(highest, y[i]);
        if (y[i] > WATER) steepest = Math.max(steepest, Math.abs(y[i + row] - y[i]) / CELL, (i + 1) % row ? Math.abs(y[i + 1] - y[i]) / CELL : 0);
      }
    }
    expect(steepest).toBeLessThan(0.45);
    expect([highest > 5, highest < 12]).toEqual([true, true]);
  });

  it('is as high between the corners of its squares as the two triangles that are drawn there', () => {
    const [x, z] = [400, -300], [nw, ne, sw, se] = [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]].map(([dx, dz]) => countryY(x + dx, z + dz));
    expect([countryY(x + 1, z + 1), countryY(x + 3, z + 3), countryY(x + 2, z + 2)]).toEqual([
      expect.closeTo(nw + (ne - nw) / 4 + (sw - nw) / 4, 6), expect.closeTo(se + (sw - se) / 4 + (ne - se) / 4, 6), expect.closeTo((ne + sw) / 2, 6),
    ]);
  });

  it('ends at the sea, all the way round: nobody can wade out of the realm', () => {
    for (const { x, z, dx, dz } of along([...SHORE, SHORE[0]], 50)) {
      // (out to sea is to one hand of the shore, all along it)
      const out = [40, -40].map((far) => [x + dz * far, z - dx * far] as const).filter(([a, b]) => shoreAt(a, b) < 0);
      expect(out.length, `${x}, ${z}`).toBeGreaterThan(0);
      for (const [a, b] of out) if (shoreAt(a, b) < -22) expect(isTooDeep(a, b), `${a}, ${b}`).toBe(true);
    }
    for (const [x, z] of [[REACH.x0, 0], [REACH.x1, 0], [0, REACH.z0], [0, REACH.z1], [9000, 9000]]) expect([isTooDeep(x, z), isOpen(x, z)]).toEqual([true, true]);
    expect(isTooDeep(ISLE[0][0] - 100, ISLE[0][1])).toBe(false);
  });

  it('has a river that is too deep to wade but at its fords', () => {
    const deep = along([...RIVER], 10).filter(({ x, z }) => !FORDS.some((ford) => Math.hypot(x - ford.x, z - ford.z) < 30));
    expect(deep.length).toBeGreaterThan(200);
    for (const { x, z } of deep) expect(isTooDeep(x, z), `${x}, ${z}`).toBe(true);
    for (const ford of FORDS) {
      expect(riverFar(ford.x, ford.z), `${ford.x}, ${ford.z}`).toBeLessThan(9);
      const on = [...along([...RIVER], 1)].sort((a, b) => Math.hypot(a.x - ford.x, a.z - ford.z) - Math.hypot(b.x - ford.x, b.z - ford.z))[0];
      for (let far = -20; far <= 20; far++) {
        const y = countryY(on.x + on.dz * far, on.z - on.dx * far);
        expect(y).toBeGreaterThan(WATER - WADE);
      }
      expect(countryY(on.x, on.z)).toBeLessThan(WATER);
    }
  });
});

describe('the roads', () => {
  it('go from the ends of the homestead\'s own to a gate at the edge of every place on the mainland', () => {
    for (const [place, [x, z]] of Object.entries(GATES)) {
      if (place in LOTS) expect(farFrom(place, x, z), place).toBe(0);
      expect(ROADS.some((road) => [road[0], road[road.length - 1]].some(([a, b]) => Math.hypot(a - x, b - z) < 3)), place).toBe(true);
      expect(roadFar(x, z)).toBeLessThan(3);
    }
    expect(Object.keys(LOTS).filter((place) => !(place in GATES))).toEqual(['ember-isle']); // (there one goes by sea)
  });

  it('are dry but where they cross the river, and in nobody\'s square', () => {
    const wet: number[][] = [];
    for (const road of ROADS) for (const { x, z } of along(road, 4)) {
      if (countryY(x, z) < WATER + 0.2) wet.push([x, z]);
      expect(Object.values(LOTS).every((it) => depthIn(boxOf(it), x, z) < 8) || Object.values(GATES).some(([a, b]) => Math.hypot(a - x, b - z) < 8), `${x}, ${z}`).toBe(true);
    }
    // the one bridge, east of the homestead
    expect(wet.length).toBeGreaterThan(2);
    for (const [x, z] of wet) expect(Math.hypot(x - 326, z + 56)).toBeLessThan(16);
  });
});

describe('the way through the air down to it', () => {
  it('ends where it comes to the ground first, however narrow the ridge', () => {
    for (let i = 0; i < 200; i++) {
      const [ax, az, bx, bz] = [380 + i, -300 + i * 0.7, 520 - i * 0.6, 100 - i], [ay, by] = [countryY(ax, az) + 6, countryY(bx, bz) - 1];
      const t = countryMeets(ax, ay, az, bx, by, bz), over = (s: number) => ay + (by - ay) * s - countryY(ax + (bx - ax) * s, az + (bz - az) * s);
      expect(t).toBeLessThanOrEqual(1);
      expect(over(t)).toBeCloseTo(0, 3);
      for (let s = 0; s < t - 1e-4; s += 0.002) expect(over(s)).toBeGreaterThan(-1e-6);
    }
    expect(countryMeets(400, 40, -300, 600, 40, 100)).toBe(Infinity);
    expect(countryMeets(400, 40, -300, 400, -40, -300)).toBeCloseTo((40 - countryY(400, -300)) / 80, 9);
    expect(countryMeets(400, -20, -300, 400, 40, -300)).toBe(0);
  });
});

describe('what the ground is of', () => {
  const at = (x: number, z: number) => ({ ...soilAt(x, z, countryY(x, z), { r: 0, g: 0, b: 0, share: 0 }) });
  it('is grass by the homestead and by every place, sand on the shores and ash on the isle', () => {
    expect([at(0, 0).share, at(HOME_REACH + 1, 0).share < 0.01]).toEqual([0, true]);
    const [x, z] = SHORE[0], beach = at(x, z);
    expect([beach.share, beach.r > 0.7]).toEqual([1, true]);
    const ash = at(ISLE[0][0] - 60, ISLE[0][1]);
    expect([ash.share, ash.r < 0.15]).toEqual([1, true]);
  });
});
