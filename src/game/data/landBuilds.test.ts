// What stands on the land: that it is laid as bricks are, how large it is beside people, and what a rock looks like that is
// being mined.
import { describe, expect, it } from 'vitest';
import { ownToWorld } from '@/lib/math';
import { UNIT } from '@/lib/scale';
import { clashes, falling } from '@/testing/bricks';
import { trapsIn } from '@/testing/traps';
import { frameOf } from '../playerPhysics/body';
import { roomFor, solidAt } from '../solidGeometry';
import { layOut, type Build } from './builds';
import { WALK_CORNER_HALF, WALK_DEEP_HALF, WALK_RUN_HALF } from './keep';
import { allRocks, boundaryStone, CAIRN, DOCK, FALL, laddersTo, PEG, rockAt, RUBBLE, SIGN, SPRING, stake, STUMP } from './landBuilds';
import { buildShape } from './shapes';
import { regionSurfaceY, TERRAIN_REGIONS } from './terrainRegions';
import { FISHING_DOCK } from './world';

const ALL: Record<string, Build> = {
  stump: STUMP, spring: SPRING, cairn: CAIRN, dock: DOCK, sign: SIGN, stone: boundaryStone(true), 'gray stone': boundaryStone(false),
  rubble: RUBBLE.wall, 'a corner in rubble': RUBBLE.corner, stake: stake(true), 'gray stake': stake(false), peg: PEG, ...Object.fromEntries(allRocks().map((rock, i) => [`rock ${i}`, rock])),
};
const { r, tall, step } = frameOf(false), somebody = { r, low: step, high: tall };

describe('what stands on the land', () => {
  it('is laid as bricks are: none is in another, none hangs in the air, and each has its color', () => {
    for (const [id, build] of Object.entries(ALL)) {
      expect([clashes(build.of), falling(build.of)], id).toEqual([[], []]);
      expect(build.of.filter(({ colour }) => !colour), id).toEqual([]);
      expect(build.of.length, id).toBeLessThan(80);
    }
  });

  it('is rubble on the very ground that a piece of a castle took up, and no higher than somebody steps', () => {
    for (const [kind, w, d] of [['wall', WALK_RUN_HALF, WALK_DEEP_HALF], ['corner', WALK_CORNER_HALF, WALK_CORNER_HALF]] as const) {
      const { size: [wide, high, deep] } = layOut(RUBBLE[kind]);
      expect([wide <= 2 * w + 0.01, wide > 1.4 * w, deep <= 2 * d + 0.01, high < step + 0.1], kind).toEqual([true, true, true, true]);
    }
  });

  it('catches nobody in it', () => {
    for (const [id, build] of Object.entries(ALL)) expect(trapsIn(buildShape(build)), id).toEqual([]);
  });

  it('has a dock as long as the bank it runs along, which one walks out on to its end', () => {
    const { startX, startZ, endX, endZ, yaw, halfWidth } = FISHING_DOCK, { size: [wide, , long] } = layOut(DOCK);
    expect(Math.abs(long - Math.hypot(endX - startX, endZ - startZ))).toBeLessThan(0.3);
    expect(Math.abs(wide / 2 - halfWidth)).toBeLessThan(0.15);
    const along = ownToWorld({ x: 0, z: 0, turn: yaw }, 0, 1);
    expect([along.x, along.z].map((v) => v * Math.hypot(endX - startX, endZ - startZ))).toEqual([expect.closeTo(endX - startX, 1), expect.closeTo(endZ - startZ, 1)]);
    const planks = [solidAt(buildShape(DOCK), { x: 0, z: 0 })];
    for (let z = -2; z < long / 2 - r - 0.35; z += 0.1) expect(roomFor(planks, [], 0, z, somebody), `at ${z}`).toBe(true);
  });

  it('has a signpost whose boards are over the heads of those who stand by it', () => {
    const boards = buildShape(SIGN).blocks.filter(([x0, , , x1]) => x1 - x0 > 0.5 && x1 - x0 > 2 * 0.36);
    expect(Math.min(...boards.map(([, y0]) => y0))).toBeGreaterThan(1.75);
    expect(roomFor([solidAt(buildShape(SIGN), { x: 0, z: 0 })], [], 0.7, 0, somebody)).toBe(true);
  });

  it('has a spring whose water falls down the front of its crag', () => {
    const { bricks, size } = layOut(SPRING), water = bricks.filter(({ colour, z }) => colour === SPRING.of.at(-1)!.colour && z > 0);
    expect(water).toHaveLength(2);
    expect(FALL.z).toBeLessThan(size[2] / 2);
    // (from the top of those bricks down to the lip at their foot)
    const half = (Math.cos(FALL.lean) * FALL.long) / 2;
    expect([FALL.y - half, FALL.y + half].map((y) => y / UNIT)).toEqual([expect.closeTo(1.6, 6), expect.closeTo(6 * 3.2, 6)]);
    expect(FALL.wide).toBeLessThan(size[0]);
  });

  it('has ladders as high as they are asked to be, one on top of the other', () => {
    const six = 48 * UNIT;
    for (const [height, many] of [[0.5, 1], [six, 1], [six + 0.1, 2], [5.6, 3], [9, 5]]) {
      const { build, high } = laddersTo(height);
      expect([build.of.length, high, high >= height, high - height < six], `${height}`).toEqual([many, expect.closeTo(many * six, 9), true, true]);
      // (the feet of each stand about the head of the one under it: its rails reach a little higher than its last rung)
      expect(layOut(build).size[1] - high).toBeGreaterThan(0);
      expect(layOut(build).size[1] - high).toBeLessThan(0.15);
      expect(laddersTo(height).build).toBe(build);
    }
  });

  it('has cairns that stand in the round top of their hill, and not over it', () => {
    const { size: [w, , d], bricks } = layOut(CAIRN);
    for (const hill of TERRAIN_REGIONS) {
      const crown = regionSurfaceY(hill, hill.x, hill.z);
      for (const { x, z } of bricks.filter(({ y }) => y < 0.01)) {
        const out = 1 + 0.35 / Math.max(0.01, Math.hypot(x, z));
        expect(crown - regionSurfaceY(hill, hill.x + x * out, hill.z + z * out), hill.id).toBeLessThan(0.05);
      }
      expect(Math.max(w, d)).toBeLessThan(3);
    }
  });
});

describe('a rock that is mined', () => {
  const size = (scale: number, hitsLeft = 4) => layOut(rockAt({ scale, variant: undefined, hitsLeft })).size;

  it('is larger the more of it there is, and about as wide as the ground it takes', () => {
    const wide = [0.8, 1.09, 1.1, 1.39, 1.4, 1.7].map((scale) => [scale, size(scale)] as const);
    expect(new Set(wide.map(([, [w]]) => w.toFixed(2))).size).toBe(3);
    for (const [scale, [w, h, d]] of wide) {
      expect(Math.max(w, d) / 2, `at ${scale}`).toBeLessThanOrEqual(1.1 * scale);
      expect(Math.max(w, d) / 2, `at ${scale}`).toBeGreaterThan(1.1 * scale * 0.55);
      expect(h).toBeGreaterThan(1);
    }
  });

  it('loses a brick of its height with every blow, and is the same rock as long as nobody strikes it', () => {
    for (const scale of [1, 1.2, 1.6]) {
      const high = [4, 3, 2, 1].map((left) => size(scale, left)[1]);
      expect(high.slice(1).map((h, i) => high[i] - h)).toEqual([0.42, 0.42, 0.42].map((h) => expect.closeTo(h, 6)));
      expect(high[3]).toBeGreaterThan(0.4);
    }
    expect(rockAt({ scale: 1.2, variant: undefined, hitsLeft: 4 })).toBe(rockAt({ scale: 1.3, variant: undefined, hitsLeft: 4 }));
    // (one with more in it than others is whole until the last four)
    expect(rockAt({ scale: 1, variant: undefined, hitsLeft: 9 })).toBe(rockAt({ scale: 1, variant: undefined, hitsLeft: 4 }));
  });

  it('shows by its color whether there is iron in it', () => {
    const shades = (variant: undefined | 'iron') => new Set(rockAt({ scale: 1, variant, hitsLeft: 4 }).of.map(({ colour }) => colour));
    expect([...shades('iron')].filter((shade) => shades(undefined).has(shade))).toEqual([]);
    // ...to the last blow
    const isRed = (colour = '') => parseInt(colour.slice(1, 3), 16) > 1.5 * parseInt(colour.slice(3, 5), 16);
    for (const scale of [1, 1.2, 1.6]) for (const hitsLeft of [4, 3, 2, 1]) {
      const red = (variant: undefined | 'iron') => rockAt({ scale, variant, hitsLeft }).of.some(({ colour }) => isRed(colour));
      expect([red('iron'), red(undefined)], `${scale}, ${hitsLeft} left`).toEqual([true, false]);
    }
  });
});
