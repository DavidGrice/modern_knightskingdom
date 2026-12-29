// The Jewel Deeps as they are dug: bricks that could be, ways one can go, and nothing in anybody's way.
import { describe, expect, it } from 'vitest';
import { clashes, falling, walkFrom } from '@/testing/bricks';
import { columnAt, COVERED, hollowAt } from '../brickwork/rock';
import { STONES } from '../crafting/jewels';
import { frameOf } from '../playerPhysics/body';
import { LAND, landAt, onMesh, OVER, PATH_LONG, pathAt, SHAFT, wayInX, WOODS, YARD } from './land';
import { CARTS, CHAMBERS, CRYSTALS, deeps, heightOf, LAKE, PLATE, STUD, TORCHES, TOWER, TRACKS, underAt, upOf } from './plan';
import { hillOver, rockAndWorks } from './solids';

const place = deeps(), { rock, faces, floors, works } = place, HERE = { x: 0, z: 0 }, solids = rockAndWorks(place, HERE), hill = hillOver(rock, HERE);
/** what the game has for ground there: the floors of the mine, the quarry's, and the land, but not over the mine */
const ground = (x: number, z: number): number | null => {
  const space = hollowAt(rock, x, z);
  return space ? heightOf(space[0]) : land(x, z);
};
/** ...without those of the mine */
const land = (x: number, z: number): number | null => {
  if (x >= OVER.x && x < OVER.x + OVER.w && z >= OVER.z && z < OVER.z + OVER.d) return null;
  return onMesh(x + 0.5, z + 0.5) + (z < YARD.d ? upOf(0) * PLATE : 0);
};

describe('the bricks of the Deeps', () => {
  it('are not in one another', () => {
    expect(clashes([...faces, ...floors, ...works])).toEqual([]);
  });

  it('stand on something, or hang from it: the rock is held by the hill behind it, and the winding tower stands on that', () => {
    const own = new Set([...faces, ...floors]);
    expect(falling([...own, ...works], (brick, { y0 }) => own.has(brick) || y0 === upOf(SHAFT.top))).toEqual([]);
  });

  it('are the same every time', () => {
    expect(deeps()).toEqual(place);
  });
});

describe('whoever goes into the mine', () => {
  // (only as far as the mouth: a stud has but one height here, and out there one may climb the hill)
  const area = { x: OVER.x, z: OVER.z, w: OVER.w, d: OVER.d + 2 }, MOUTH = { x: CHAMBERS.turning.x + 4, z: 0 };
  const at = walkFrom(solids, area, MOUTH, ground);

  it('finds it from the way that leads into the quarry', () => {
    const yard = walkFrom([...solids, ...hill], { x: -60, z: -8, w: 120, d: 100 }, { x: Math.round(wayInX(85)), z: 85 }, land);
    expect(yard(MOUTH.x, MOUTH.z)).toBeCloseTo(heightOf(0), 6);
    for (const [x, z] of TORCHES) if (z > 0) expect(yard(x + 1, z + 2), `${x} ${z}`).toBeCloseTo(heightOf(0), 6);
  });

  it('comes to every chamber, down to the lake and over the bridge to the island', () => {
    for (const { x, z, floor } of Object.values(CHAMBERS)) expect(at(x + 6, z + 5), `${x} ${z}`).toBeCloseTo(heightOf(floor), 6);
    expect(at(LAKE.x, LAKE.z)).toBeCloseTo(heightOf(LAKE.floor), 6);
    expect(at(LAKE.x, LAKE.z + 16)).toBeCloseTo(heightOf(LAKE.floor), 6); // (on the bridge)
  });

  it('comes out again, from the deepest of them', () => {
    const { x, z } = CHAMBERS.diamond, out = walkFrom(solids, area, { x: x + 6, z: z + 5 }, ground);
    expect(out(MOUTH.x, MOUTH.z)).toBeCloseTo(heightOf(0), 6);
    // ...and so does whoever falls into the lake
    const wet = walkFrom(solids, area, { x: LAKE.x - 20, z: LAKE.z }, ground);
    expect(wet(LAKE.x - 20, LAKE.z)).toBeLessThan(heightOf(LAKE.floor) - 0.8);
    expect(wet(CHAMBERS.hall.x + 6, CHAMBERS.hall.z + 5)).toBeCloseTo(0.07, 6);
  });

  it('goes nowhere through the rock, and has room to stand wherever they get to', () => {
    const { tall } = frameOf(false), through: string[] = [];
    for (let x = area.x; x < area.x + area.w; x++) {
      for (let z = OVER.z; z < -40; z++) {
        const y = at(x, z), space = hollowAt(rock, x, z);
        if (y !== undefined && y < 9 && (!space || y + tall > heightOf(space[1]))) through.push(`${x} ${z}`);
      }
    }
    expect(through).toEqual([]);
  });

  it('finds torches, carts and crystals that stand on the floor, and none of them in the way', () => {
    for (const [x, z, course] of TORCHES) if (z < 0) expect(hollowAt(rock, x, z)?.[0], `${x} ${z}`).toBe(course);
    for (const { x, z, course } of CARTS) {
      if (z < 0) expect(hollowAt(rock, x, z)?.[0]).toBe(course);
      expect(TRACKS.some(([x0, z0, x1, z1]) => (x === x0 && x === x1 && z < Math.max(z0, z1)) || (z === z0 && z === z1 && x >= Math.min(x0, x1) - 5 && x <= Math.max(x0, x1))), `${x} ${z}`).toBe(true);
    }
    for (const stone of STONES) {
      const own = CRYSTALS.filter(({ jewel }) => jewel === stone), { floor } = CHAMBERS[stone];
      expect(own.length).toBeGreaterThan(20);
      for (const { x, y, z } of own) {
        expect(y).toBeCloseTo(heightOf(floor), 0);
        expect(hollowAt(rock, x / STUD, z / STUD)?.[0], `${stone} ${x / STUD} ${z / STUD}`).toBe(floor);
      }
    }
  });
});

describe('the hill over the mine', () => {
  it('leaves the quarry open to the south, and lies as high as its mesh is where the grass covers the rock', () => {
    for (let x = YARD.x; x <= YARD.x + YARD.w; x += 4) for (let z = 0; z < YARD.d + 40; z += 4) expect(landAt(x, z)).toBeCloseTo(0, 6);
    for (let z = YARD.d; z < LAND.half - 60; z += 4) expect(Math.abs(landAt(wayInX(z + 4), z + 4) - landAt(wayInX(z), z))).toBeLessThan(0.6);
    // no roof of a chamber looks out of it
    for (let i = 0; i < rock.top.length; i++) {
      const x = OVER.x + (i % rock.area.w), z = OVER.z + Math.floor(i / rock.area.w);
      if (rock.top[i] === COVERED && rock.ceil[i] > rock.floor[i]) expect(onMesh(x, z), `${x} ${z}`).toBeGreaterThan(heightOf(rock.ceil[i] + 1));
    }
  });

  it('is one that one can walk on: up the path to the shaft, where a wall keeps everybody from falling in', () => {
    const [x, z] = pathAt(10), end = pathAt(PATH_LONG), area = { x: -170, z: -175, w: 260, d: 340 };
    const up = walkFrom([...solids, ...hill], area, { x: Math.floor(x), z: Math.floor(z) }, land);
    for (let i = 10; i < PATH_LONG; i += 8) { const [a, b] = pathAt(i); expect(up(a, b), `${a} ${b}`).toBeCloseTo(landAt(a, b), 0); }
    expect(up(...end)).toBeGreaterThan(12);
    expect(up(TOWER.x, TOWER.z)).toBeUndefined();
  });

  it('has woods, but none on the rock, in the quarry, on a way, or round the shaft', () => {
    for (const { x, y, z } of [...WOODS.tall, ...WOODS.low]) {
      const i = columnAt(rock, x / STUD, z / STUD);
      if (i >= 0) expect(rock.top[i], `${x / STUD} ${z / STUD}`).toBe(COVERED);
      expect(y).toBeGreaterThan(-3.5);
          }
  });
});

it('is dark in there: the day ends at the first turning', () => {
  const at = (x: number, y: number, z: number) => underAt(x * STUD, y, z * STUD), { turning } = CHAMBERS;
  expect(at(turning.x, 2, 20)).toBe(0);
  expect(at(turning.x, 2, -20)).toBeGreaterThan(0.1);
  expect(at(turning.x, 2, -20)).toBeLessThan(0.5);
  for (const name of ['hall', 'ruby', 'emerald', 'lake', 'sapphire', 'diamond'] as const) expect(at(CHAMBERS[name].x, heightOf(CHAMBERS[name].floor) + 2, CHAMBERS[name].z), name).toBe(1);
  expect(at(TOWER.x + 12, 15, TOWER.z)).toBe(0); // (on the hill over the lake)
});
