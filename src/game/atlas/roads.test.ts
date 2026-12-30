// The roads of a map: lines, made out of the plates that a road is paved with.
import { describe, expect, it } from 'vitest';
import type { Way } from '@/lib/land';
import type { Point } from '@/lib/outlines';
import { ROAD_HALF_WIDTH, ROAD_TILE, rotMask, routeCells } from '../data/road';
import { homePlates, laidPlates, placedPlate, waysOf, type Plate } from './roads';

const [N, E, S, W] = [1, 2, 4, 8], LONG = 10;
const plate = (x: number, z: number, mask: number, turn = 0): Plate => ({ x: x * LONG, z: z * LONG, long: LONG, turn, mask });
const ends = ({ line }: Way): Point[] => [line[0], line[line.length - 1]];
const long = ({ line }: Way): number => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);
/** the same points, whichever way one goes along them */
const oneWay = (points: Point[]): string => [points, [...points].reverse()].map((way) => way.map(([x, z]) => `${x.toFixed(1)} ${z.toFixed(1)}`).join(', ').replaceAll('-0.0', '0.0')).sort()[0];

describe('a road on a map', () => {
  it('is one line, however many plates it is laid of, and in whatever order', () => {
    const plates = [0, 3, 1, 4, 2].map((x) => plate(x, 0, E | W)), ways = waysOf(plates);
    expect(ways).toHaveLength(1);
    expect(oneWay(ends(ways[0]))).toBe('-5.0 0.0, 45.0 0.0');
    expect(long(ways[0])).toBeCloseTo(50, 6);
  });

  it('goes round a corner, and is as wide as the way that is printed on its plates', () => {
    const [way, ...more] = waysOf([plate(0, 1, N | S), plate(0, 0, S | E), plate(1, 0, W | E)]);
    expect(more).toEqual([]);
    expect(oneWay(ends(way))).toBe('0.0 15.0, 15.0 0.0');
    // a quarter of a circle round the corner of its plate, which is shorter than from side to middle to side
    expect(long(way)).toBeGreaterThan(20 + 7.5);
    expect(long(way)).toBeLessThan(20 + 8);
    expect(way.half).toBeCloseTo((LONG * ROAD_HALF_WIDTH) / ROAD_TILE, 9);
    for (const [x, z] of way.line) expect(Math.min(Math.hypot(x - 5, z - 5), Math.abs(x) + (z >= 5 ? 0 : 9), Math.abs(z) + (x >= 5 ? 0 : 9))).toBeLessThan(5 + 1e-6);
  });

  it('parts at a fork into one line for each way out of it', () => {
    const ways = waysOf([plate(0, 0, N | E | S), plate(0, -1, N | S), plate(1, 0, W | E), plate(0, 1, N | S)]);
    expect(ways.map((way) => oneWay(ends(way))).sort()).toEqual(['0.0 0.0, 0.0 -15.0', '0.0 0.0, 0.0 15.0', '0.0 0.0, 15.0 0.0'].map((line) => oneWay(line.split(', ').map((at) => at.split(' ').map(Number) as unknown as Point))).sort());
    expect(waysOf([plate(0, 0, N | E | S | W)])).toHaveLength(4);
  });

  it('is laid as its plates are turned', () => {
    const [way] = waysOf([plate(0, 0, N | S, Math.PI / 2)]);
    expect(oneWay(ends(way))).toBe('-5.0 0.0, 5.0 0.0');
  });

  it('goes through a plate that has a single way in, to its far side', () => {
    expect(waysOf([plate(0, 0, S)]).map((way) => oneWay(ends(way)))).toEqual(['0.0 -5.0, 0.0 5.0']);
    expect(waysOf([plate(0, 0, 0)])).toEqual([]);
  });

  it('may go round in a ring', () => {
    const [ring, ...more] = waysOf([plate(0, 0, S | E), plate(1, 0, S | W), plate(1, 1, N | W), plate(0, 1, N | E)]);
    expect(more).toEqual([]);
    expect(long(ring)).toBeCloseTo(Math.PI * 10, 0);
    expect(Math.hypot(ring.line[0][0] - ring.line.at(-1)![0], ring.line[0][1] - ring.line.at(-1)![1])).toBeLessThan(0.01);
  });
});

describe('where the plates come from', () => {
  it('at home they are the cells of the road, each open to the ones beside it, and the last of a road on to its far side', () => {
    const plates = homePlates(), cells = routeCells();
    expect(plates).toHaveLength(cells.length);
    const at = new Map(plates.map(({ x, z, mask }) => [`${Math.round(x / ROAD_TILE)},${Math.round(z / ROAD_TILE)}`, mask]));
    for (const [x, z] of cells) {
      const beside = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dz], side) => (at.has(`${x + dx},${z + dz}`) ? 1 << side : 0)).reduce((sum, bit) => sum | bit, 0);
      expect(at.get(`${x},${z}`)).toBe([N, E, S, W].includes(beside) ? beside | rotMask(beside, 2) : beside);
    }
    // all of it hangs together: from every line one gets to another
    const ways = waysOf(plates), points = ways.flatMap(ends).map(([x, z]) => `${Math.round(x)} ${Math.round(z)}`);
    expect(ways.length).toBeGreaterThan(5);
    expect(ways.length).toBeLessThan(cells.length / 2);
    for (const way of ways) expect(ends(way).some(([x, z]) => points.filter((other) => other === `${Math.round(x)} ${Math.round(z)}`).length > 1)).toBe(true);
  });

  it("of a world they are laid as its map has them: a straight one north and south, a corner north and east, and turned by quarters", () => {
    const plates = laidPlates([{ kind: 'straight', x: 1, z: 2, quarters: 0 }, { kind: 'corner', x: 3, z: 4, quarters: 1 }] as never, 11.2, (x, z) => ({ x: x * 100, z: z * 100 }));
    expect(plates).toEqual([{ x: 100, z: 200, long: 11.2, mask: N | S }, { x: 300, z: 400, long: 11.2, mask: rotMask(N | E, 1) }]);
  });

  it('of the player they are the loose pieces of the catalogue that are plates of a road', () => {
    const at = { x: 5, z: 6, turn: 1 };
    expect(placedPlate('gen_l4109612', at, 12.8)).toEqual({ ...at, long: 12.8, mask: N | S });
    expect(placedPlate('gen_l4109613', at, 12.8)?.mask).toBe(15);
    expect([placedPlate('gen_l300100', at, 1), placedPlate('forge', at, 4)]).toEqual([null, null]);
  });
});
