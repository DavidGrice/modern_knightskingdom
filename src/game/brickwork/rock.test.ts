// Rock that is hollow inside: what of it is laid, and what one stands on in there.
import { describe, expect, it } from 'vitest';
import { clashes } from '@/testing/bricks';
import { mulberry32 } from '@/lib/rng';
import { BRICK, BRICKS, small, studsUnder } from './lay';
import { columnAt, COVERED, groundIn, hollowAt, layRock, overTheFloors, rockOf, rough } from './rock';

// a cliff six courses high to the south of 12, land north of it, and a passage into a room that lies a step lower
const area = { x: -10, z: -10, w: 20, d: 30 };
const rock = rockOf(area, (_, z) => (z >= 12 ? 0 : z >= 6 ? 6 : COVERED), (x, z) => (
  z >= -6 && z < 2 && Math.abs(x + 0.5) < 5 ? [-1, 5] : z >= 2 && z < 12 && Math.abs(x + 0.5) < 2 ? [0, 4] : null
));
const seams = { rock: () => ['#111111'], floor: () => ['#222222'] };
const { faces, floors } = layRock(rock, small(BRICKS, 16, 2), 0, seams, mulberry32(1));
const laid = new Set(faces.flatMap((brick) => studsUnder(brick).map(([x, z]) => `${x} ${brick.at[1] / BRICK} ${z}`)));
const inside = (x: number, course: number, z: number): boolean => { const space = hollowAt(rock, x, z); return !!space && course >= space[0] && course < space[1]; };
const isRock = (x: number, course: number, z: number): boolean => {
  const i = columnAt(rock, x, z);
  return i < 0 || (course < rock.top[i] && !inside(x, course, z));
};

describe('rock that is hollow inside', () => {
  it('is laid wherever one sees it, from the inside or the open, and nowhere else', () => {
    // (land that lies on it hides it from the open, and nobody sees under the ground out there)
    const seenFrom = (x: number, course: number, z: number, isCovered: boolean) => inside(x, course, z) || (!isCovered && course >= 0 && !isRock(x, course, z));
    for (let z = area.z; z < area.z + area.d; z++) {
      for (let x = area.x; x < area.x + area.w; x++) {
        for (let course = -1; course < 8; course++) {
          const isCovered = rock.top[columnAt(rock, x, z)] === COVERED, beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, k]) => seenFrom(x + i, course, z + k, isCovered));
          const over = hollowAt(rock, x, z)?.[1] === course, high = rock.top[columnAt(rock, x, z)], ledge = high > 0 && course === high - 1;
          expect(laid.has(`${x} ${course} ${z}`), `${x} ${course} ${z}`).toBe(isRock(x, course, z) && (beside || over || ledge));
        }
      }
    }
  });

  it('has a floor of plates, but where the rock itself is the edge of a step', () => {
    const under = new Set(floors.flatMap((brick) => studsUnder(brick).map(([x, z]) => `${x} ${z}`)));
    for (let z = area.z; z < area.z + area.d; z++) {
      for (let x = area.x; x < area.x + area.w; x++) {
        const space = hollowAt(rock, x, z);
        expect(under.has(`${x} ${z}`) || !!space && laid.has(`${x} ${space[0] - 1} ${z}`), `${x} ${z}`).toBe(!!space);
      }
    }
    expect(clashes([...faces, ...floors])).toEqual([]);
    expect(new Set(floors.map(({ at }) => at[1]))).toEqual(new Set([-1, -BRICK - 1]));
  });

  it('is solid wherever it is laid but under a floor: the edge of a step is no wall', () => {
    const solid = new Set(overTheFloors(rock, faces, 0).flatMap((brick) => studsUnder(brick).map(([x, z]) => `${x} ${brick.at[1] / BRICK} ${z}`)));
    let steps = 0;
    for (const spot of laid) {
      const [x, course, z] = spot.split(' ').map(Number), space = hollowAt(rock, x, z), isUnder = !!space && course < space[0];
      if (isUnder) steps++;
      expect(solid.has(spot), spot).toBe(!isUnder);
    }
    expect(steps).toBeGreaterThan(0);
    expect([...solid].filter((spot) => !laid.has(spot))).toEqual([]);
  });

  it('has ground where it is hollow, and each spot of it once', () => {
    const seen = new Map<string, number>();
    for (const { x0, z0, x1, z1, course } of groundIn(rock)) {
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { expect(seen.has(`${x} ${z}`)).toBe(false); seen.set(`${x} ${z}`, course); }
    }
    for (let z = area.z; z < area.z + area.d; z++) for (let x = area.x; x < area.x + area.w; x++) expect(seen.get(`${x} ${z}`)).toBe(hollowAt(rock, x, z)?.[0]);
  });
});

it('is rough by the same chance every time, and as often low as high', () => {
  const some = Array.from({ length: 4000 }, (_, i) => rough((i % 80) * 3, Math.floor(i / 80) * 3, 3, 5));
  expect(rough(7, 8, 3, 5)).toBe(rough(6, 6, 3, 5));
  expect(rough(7, 8, 3, 6)).not.toBe(rough(7, 8, 3, 5));
  expect(some.reduce((sum, v) => sum + v, 0) / some.length).toBeCloseTo(0.5, 1);
  expect(some.filter((v) => v < 0.1).length / some.length).toBeCloseTo(0.1, 1);
});
