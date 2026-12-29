import { describe, expect, it } from 'vitest';
import { FOOT, STEEPEST, valleyFrom, type Valley } from './valley';

type Height = (x: number, z: number) => number | null;
const REACH = { minX: -120, maxX: 120, minZ: -120, maxZ: 120 };
const from = (x: number, z: number) => ({ x, z });
/** the valley round the middle of a landscape 240 m wide */
const valley = (height: Height): Valley => valleyFrom(height, REACH, from(0, 0))!;
/** level as far as `level` metres from the middle, and rising from there, `slope` metres with each */
const bowl = (level: number, slope: number, floor = 0): Height => (x, z) => floor + Math.max(0, Math.hypot(x, z) - level) * slope;
/** how far one gets from the middle, to the east */
const reachOf = (v: Valley) => { let x = 0; while (v.holds(x + 0.1, 0)) x += 0.1; return x; };

describe('a valley', () => {
  it('is all one can walk to, up to where the mountains get too steep', () => {
    const v = valley(bowl(50, 1.2));
    expect(reachOf(v)).toBeGreaterThan(49);
    expect(reachOf(v)).toBeLessThan(51.5);
    // whichever way they face: none is climbed by walking up it slantwise
    for (let a = 0; a < 6.3; a += 0.1) expect([v.holds(Math.cos(a) * 48, Math.sin(a) * 48), v.holds(Math.cos(a) * 52.5, Math.sin(a) * 52.5)]).toEqual([true, false]);
  });

  it('ends on a gentle flank too, so many metres above where one arrives', () => {
    const v = valley(bowl(50, 0.4, 12));
    expect(Math.abs(reachOf(v) - (50 + FOOT / 0.4))).toBeLessThan(1.5);
  });

  it("takes in the hills it goes round, to the top, and not those past its border", () => {
    const cone = (x: number, z: number, cx: number, cz: number, high: number) => Math.max(0, high - Math.hypot(x - cx, z - cz) * 0.5);
    const inside = valley((x, z) => bowl(80, 1.2)(x, z)! + cone(x, z, 30, 0, 14));
    expect([inside.holds(30, 0), inside.holds(0, 0)]).toEqual([true, true]);
    const outside = valley((x, z) => bowl(50, 1.2)(x, z)! + cone(x, z, 90, 0, 14));
    expect(outside.holds(90, 0)).toBe(false);
  });

  it('is cut by whatever is too steep: a pillar of rock, and level ground on top of a cliff', () => {
    const pillar = valley((x, z) => (Math.hypot(x - 20, z) < 5 ? 6 : bowl(60, 1.2)(x, z)));
    expect([pillar.holds(20, 0), pillar.holds(12, 0), pillar.holds(28, 0)]).toEqual([false, true, true]);
    const cliff = valley((x, z) => (x > 25 ? 3 : bowl(60, 1.2)(x, z)));
    expect([cliff.holds(40, 0), cliff.holds(23, 0)]).toEqual([false, true]);
    // a ramp leads up to it at one end
    const ramp = valley((x, z) => (x > 25 ? 3 : z > 30 && x > 15 ? (x - 15) * 0.3 : 0));
    expect(ramp.holds(40, 0)).toBe(true);
  });

  it('goes on over a step one brick high, such as the bridge at the River Landing begins and ends with', () => {
    const BRICK = 0.96;
    expect(BRICK).toBeLessThan(STEEPEST);
    // a bridge 12 m wide over a chasm 10 m wide, its deck a brick above either bank
    const banks = valley((x, z) => (x < 20 || x > 30 ? 0 : Math.abs(z) < 6 ? BRICK : null));
    expect([banks.holds(25, 0), banks.holds(60, 0), banks.holds(25, 10)]).toEqual([true, true, false]);
    const higher = valley((x, z) => (x < 20 || x > 30 ? 0 : Math.abs(z) < 6 ? 2 * BRICK : null));
    expect([higher.holds(25, 0), higher.holds(60, 0)]).toEqual([false, false]);
  });

  it('is cut by a wall, however thin: a castle has walls that fit between two of the points it is worked out at', () => {
    /** a wall across the whole land, so high, from 0.8 m to 0.2 m before the 31st metre, with a gate at one end */
    const walled = (high: number, gate = 0) => valley((x, z) => (x > 30.2 && x < 30.8 && z <= 40 - gate ? high : Math.abs(z) > 40 ? null : 0));
    expect([walled(4).holds(20, 0), walled(4).holds(40, 0)]).toEqual([true, false]);
    expect([walled(4, 4).holds(20, 0), walled(4, 4).holds(40, 0)]).toEqual([true, true]);
    expect(walled(1.02).holds(40, 0)).toBe(true); // not worth the name
  });

  it('ends where the way on is no wider than a point', () => {
    /** two fields, 16 m apart, and a path so wide between them */
    const fields = (path: number) => valley((x, z) => (Math.abs(z) > 40 || (x > 20 && x < 36 && Math.abs(z) > path / 2) ? null : 0));
    const narrow = fields(1);
    expect([narrow.holds(0, 0), narrow.holds(28, 0), narrow.holds(60, 0)]).toEqual([true, false, false]);
    const wide = fields(5);
    expect([wide.holds(28, 0), wide.holds(60, 0)]).toEqual([true, true]);
  });

  it('has no ground where the landscape has none, and is not where there is none at all', () => {
    const holed = valley((x, z) => (Math.hypot(x + 20, z) < 6 ? null : 0));
    expect([holed.holds(-20, 0), holed.holds(-29, 0), holed.holds(-11, 0)]).toEqual([false, true, true]);
    expect(valleyFrom(() => null, REACH, from(0, 0))).toBeNull();
    expect(valleyFrom(() => 0, REACH, from(500, 0))).toBeNull();
  });
});
