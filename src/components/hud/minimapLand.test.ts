// @vitest-environment happy-dom
import '@/testing/page';
import { afterEach, describe, expect, it } from 'vitest';
import { placeAt, WORLD_DESTINATION_BY_ID } from '@/game/data/worlds';
import { layHomeGround, mountGround, unmountGround } from '@/game/ground';
import { plate, slope } from '@/testing/ground';
import { sceneryIn } from '@/game/scenery';
import { UNIT } from '@/lib/scale';
import { buildingsOf, LAND_POINTS, mapLand, mapView, shadeLand } from './minimapLand';

// The land on the minimap as numbers: a row of points per line, north first, each four numbers, the last how thick. (The
// page these tests stand on has canvases to hold a picture, but none that paints one.)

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
});

describe('the land the minimap is of', () => {
  const RUINS = WORLD_DESTINATION_BY_ID['template-08'], FIRST = WORLD_DESTINATION_BY_ID['challenge-1'];
  afterEach(() => {
    unmountGround();
    layHomeGround(null);
  });

  it('is the homestead at home, as far as one can walk', () => {
    const { picture, ...square } = mapLand(null);
    expect(square).toEqual({ x: 0, z: 0, half: 200 });
    expect([picture?.width, picture?.height]).toEqual([LAND_POINTS, LAND_POINTS]);
  });

  it('is all of the land of an open world, about the middle of that, and a little more', () => {
    // 900 m of it from west to east, 600 from north to south, and its middle nowhere near where the player comes in
    mountGround(RUINS.id, slope(2900, 3800, 700, 1300, 5));
    const { picture, ...square } = mapLand(RUINS);
    expect(square).toEqual({ x: 3350, z: 1000, half: expect.closeTo(450 * 1.08, 6) });
    expect(picture).not.toBeNull();
  });

  it('is what lies round the origin of any other place, whichever way it goes farther', () => {
    const { x, z } = FIRST.origin;
    for (const [dx, dz] of [[30, 0], [-30, 0], [0, 30], [0, -30]]) {
      mountGround(FIRST.id, plate(x + dx, 0, z + dz, 100));
      expect(mapLand(FIRST)).toMatchObject({ x, z, half: expect.closeTo(130 * 1.08, 6) });
    }
  });

  it('has no picture before the ground there is laid: what is laid then is another place\'s', () => {
    const empty = { ...RUINS.origin, half: RUINS.radius * 1.08, picture: null };
    expect(mapLand(RUINS)).toEqual(empty);
    mountGround(FIRST.id, plate(3100, 0, 1000, 100));
    expect(mapLand(RUINS)).toEqual(empty);
    mountGround(RUINS.id, plate(3100, 0, 1000, 100));
    expect(mapLand(RUINS).picture).not.toBeNull();
  });

  it('is painted once, and again as soon as other ground is laid', () => {
    mountGround(RUINS.id, plate(3100, 0, 1000, 100));
    const first = mapLand(RUINS);
    expect(mapLand(RUINS)).toBe(first);
    mountGround(RUINS.id, plate(3100, 0, 1000, 150));
    expect(mapLand(RUINS).half).toBeCloseTo(150 * 1.08, 6);
    const there = mapLand(RUINS), home = mapLand(null);
    expect([home === there, mapLand(null) === home]).toEqual([false, true]);
  });
});

describe('what the minimap shows of it', () => {
  const picture = null, world = { x: 3350, z: 1000, half: 500, picture };

  it('is all of it on the large map, wherever the player is', () => {
    expect(mapView(world, { x: 2900, z: 1400 }, true)).toEqual({ x: 3350, z: 1000, half: 500 });
  });

  it('is what lies round the player on the small one: as much as of the homestead, and no farther than there is land', () => {
    expect(mapView(world, { x: 3300, z: 1100 }, false)).toEqual({ x: 3300, z: 1100, half: 200 });
    expect(mapView(world, { x: 2900, z: 1450 }, false)).toEqual({ x: 3050, z: 1300, half: 200 });
    expect(mapView(world, { x: 3840, z: 520 }, false)).toEqual({ x: 3650, z: 700, half: 200 });
  });

  it('is all of a place that is no larger than that', () => {
    const room = { x: 10, z: -20, half: 45, picture };
    expect(mapView(room, { x: 30, z: 0 }, false)).toEqual({ x: 10, z: -20, half: 45 });
    expect(mapView({ ...room, half: 200 }, { x: 130, z: 99 }, false)).toEqual({ x: 10, z: -20, half: 200 });
  });
});

describe('the buildings on the minimap', () => {
  const at = (world: string) => buildingsOf(sceneryIn(world)).map(({ x, z, turn, wide, deep }) => [x, z, turn, wide, deep].map((n) => Math.round(n * 10) / 10));

  it('are the castles, their walls and the river bridge, where they stand and as large as they are', () => {
    // King Leo's looks north: the foot of its bridge is that far to the north of the middle of its hill
    const castle = placeAt('template-01', 'castle');
    expect(at('template-01')).toEqual([[castle.x, castle.z + 140.85 * UNIT, Math.PI, 16.8, 12.3].map((n) => expect.closeTo(n, 1))]);
    expect(at('template-03').map(([, , , wide, deep]) => [wide, deep])).toEqual([[4.6, 8.1], [4.6, 8.1]]);
    expect(at('template-05')).toHaveLength(6);
    expect(at('template-06')).toHaveLength(1);
  });

  it('are nothing smaller, and there is none where the original has none', () => {
    expect(['template-02', 'template-04', 'template-07', 'template-08', 'challenge-1'].flatMap(at)).toEqual([]);
  });
});
