import { describe, expect, it } from 'vitest';
import { drawBorder, LAND_POINTS, shadeLand } from './minimapLand';

// The land on the minimap as numbers: a row of points per line, north first, each four numbers, the last how thick.

describe('the land as the minimap paints it', () => {
  const thickness = (points: Uint8ClampedArray, col: number, row: number) => points[(row * LAND_POINTS + col) * 4 + 3];

  it('is thicker the higher it stands, from its own lowest point to its own highest', () => {
    // a slope rising toward the east, about a middle that is not 0
    const land = shadeLand((x) => 50 + x, 1000, -300, 64);
    const row = 20, along = [0, 40, 80, LAND_POINTS - 1].map((col) => thickness(land, col, row));
    expect(along).toEqual([...along].sort((a, b) => a - b));
    expect(new Set(along).size).toBe(4);
    expect([along[0], along[3]]).toEqual([Math.round(255 * 0.22), Math.round(255 * 0.72)]);
    expect([...land.slice(0, 3)]).toEqual([122, 98, 56]);
  });

  it('is clear where there is no ground, and level ground is painted all the same', () => {
    // a room in the north-west quarter, and nothing else: the Crypt's map is its rooms
    const land = shadeLand((x, z) => (x < 10 && z < 10 ? 0 : null), 10, 10, 64);
    const last = LAND_POINTS - 1;
    expect(thickness(land, 0, 0)).toBeGreaterThan(0);
    expect([thickness(land, last, 0), thickness(land, 0, last), thickness(land, last, last)]).toEqual([0, 0, 0]);
  });

  it('has a thin line of gold round a valley, and round a pillar of rock in it, just outside what can be walked', () => {
    // a valley 80 m across, with a pillar of rock in it 12 m across, on a map a metre to the point
    const at = (col: number, row: number) => ({ x: col - 63.5, z: row - 63.5 });
    const inIt = (x: number, z: number) => Math.hypot(x, z) < 40 && Math.hypot(x - 20, z) > 6;
    const land = drawBorder(shadeLand((x, z) => (inIt(x, z) ? 0 : null), 0, 0, LAND_POINTS / 2));
    const kind = (col: number, row: number) => {
      const [r, , , thick] = land.subarray((row * LAND_POINTS + col) * 4);
      return thick === 0 ? 'clear' : r === 122 ? 'land' : 'line';
    };
    for (let row = 0; row < LAND_POINTS; row++) {
      for (let col = 0; col < LAND_POINTS; col++) {
        const { x, z } = at(col, row), next = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => inIt(x + dx, z + dz));
        expect(kind(col, row)).toBe(inIt(x, z) ? 'land' : next ? 'line' : 'clear');
      }
    }
  });

  it('has no line past the edge of the map, where the land goes on', () => {
    const land = drawBorder(shadeLand(() => 0, 0, 0, 64));
    expect(new Set(land.filter((_, i) => i % 4 === 0))).toEqual(new Set([122]));
  });
});
