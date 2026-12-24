import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { broughtIn, standingIn, type PlotInPlace } from './claims';
import { CLAIM_RADIUS } from './data/buildables';
import { HIDEOUT_AT, hideoutSpot } from './data/hideouts';
import { placeAt } from './data/worlds';
import { mountGround, unmountGround } from './ground';
import { useGameStore } from './store/gameStore';
import type { CharacterConfig, PlacedBuilding } from './types';
import { plate } from '@/testing/ground';

/** a level valley 200 m square round (0, 0), and nothing past it */
const FIELD: Pick<PlotInPlace, 'holds' | 'heightAt'> = {
  holds: (x, z) => Math.abs(x) <= 100 && Math.abs(z) <= 100,
  heightAt: (x, z) => (Math.abs(x) <= 100 && Math.abs(z) <= 100 ? 5 : null),
};
const plot = (x: number, z: number, more: Partial<PlotInPlace> = {}): PlotInPlace => ({
  claim: { x, z, groundY: 5 }, settled: false, pieces: [], goal: { x: 0, z: 0 }, standing: [], ...FIELD, ...more,
});
const house = (x: number, z: number) => ({ type: 'bed', rot: 0 as const, x, z });

describe('a plot', () => {
  it('stays where it was claimed as long as one can get to any of it', () => {
    expect(broughtIn(plot(40, -30))).toBeNull();
    expect(broughtIn(plot(100 + CLAIM_RADIUS, 0))).toBeNull();
    expect(broughtIn(plot(101 + CLAIM_RADIUS, 0))).not.toBeNull();
  });

  it('is brought in by whole steps of 14 m, as near to its goal as those go', () => {
    expect(broughtIn(plot(703, -520))).toEqual({ x: 703 - 50 * 14, z: -520 + 37 * 14 });
    const goal = { x: 21, z: -60 };
    const at = broughtIn(plot(1000.35, 2000.7, { goal }))!;
    expect([(at.x - 1000.35) / 14, (at.z - 2000.7) / 14].map((n) => Math.abs(n - Math.round(n)) < 1e-9)).toEqual([true, true]);
    expect(Math.max(Math.abs(at.x - goal.x), Math.abs(at.z - goal.z))).toBeLessThanOrEqual(7);
  });

  it('is not set down with a house on somebody, a hall or a tree', () => {
    const pieces = [house(280 - 6, 6)]; // 6 m west and south of its middle
    expect(broughtIn(plot(280, 0, { pieces }))).toEqual({ x: 0, z: 0 });
    // somebody stands where that would be; and somebody else, with room about him, by the next place over
    const standing = [{ x: -6, z: 6, r: 1 }, { x: 8, z: 9, r: 2.5 }];
    const at = broughtIn(plot(280, 0, { pieces, standing }))!;
    expect(at).not.toEqual({ x: 0, z: 0 });
    expect(Math.hypot(at.x, at.z)).toBe(14);
    expect(at.x).not.toBe(14); // (the house would come to stand at (8, 6))
    expect(broughtIn(plot(280, 0, { standing }))).toEqual({ x: 0, z: 0 }); // with nothing built, nobody is in the way
  });

  it('goes to level ground, or to the most level about', () => {
    // a terrace 3 m high to the east of x = 5
    const terrace = { ...FIELD, heightAt: (x: number, z: number) => (FIELD.holds(x, z) ? (x > 5 ? 8 : 5) : null) };
    expect(broughtIn(plot(280, 0, terrace))).toEqual({ x: -14, z: 0 });
    // everywhere sloping, and less so with every metre to the south
    const hill = { ...FIELD, heightAt: (x: number, z: number) => (FIELD.holds(x, z) ? x * (110 - z) * 0.001 : null) };
    expect(broughtIn(plot(280, 0, hill))).toEqual({ x: 0, z: 28 });
  });

  it('with people settled on it leaves a slope, where one without them stays', () => {
    const slope = { ...FIELD, heightAt: (x: number, z: number) => (!FIELD.holds(x, z) ? null : z < 20 ? 5 : 5 + (z - 20) * 0.4) };
    const claim = { x: 0, z: 56, groundY: slope.heightAt(0, 56)! };
    expect(broughtIn(plot(0, 0, { ...slope, claim }))).toBeNull();
    expect(broughtIn(plot(0, 0, { ...slope, claim, settled: true }))).toEqual({ x: 0, z: 0 });
    expect(broughtIn(plot(0, 0, { ...slope, settled: true }))).toBeNull();
  });
});

describe('what stands in a world already', () => {
  it('is its people, its hall, the band that lies there and its trees, but not the place kept for a plot', () => {
    const there = standingIn('template-06', [{ id: 'n1', kind: 'tree', x: 1, z: 2, world: 'template-06' }, { id: 'n2', kind: 'tree', x: 3, z: 4 }] as never);
    const storm = placeAt('template-06', 'storm'), band = hideoutSpot(HIDEOUT_AT['template-06']), kept = placeAt('template-06', 'plot');
    expect(there).toContainEqual(expect.objectContaining({ x: storm.x, z: storm.z }));
    expect(there).toContainEqual(expect.objectContaining(band));
    expect(there).toContainEqual({ x: 1, z: 2, r: 1.2 });
    expect(there.some((s) => s.x === 3 || (s.x === kept.x && s.z === kept.z))).toBe(false);
  });
});

describe('arriving at a world where one has claimed a plot', () => {
  const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
  const RUINS = 'template-08';
  const fenwick = placeAt(RUINS, 'fenwick');
  const game = () => useGameStore.getState();
  /** what the player built at the plot round (x, z), and what is not on it */
  const built = (x: number, z: number, y: number): PlacedBuilding[] => [
    { id: 'b901', type: 'stonewall', x: x - 4, z: z + 8, y, rot: 0, world: RUINS },
    { id: 'b902', type: 'torch', x: x + 9, z: z - 9, y: y + 2.4, rot: 1, world: RUINS },
    { id: 'b903', type: 'bed', x: x + 2, z: z + 2, rot: 0, world: RUINS },
  ];
  const elsewhere: PlacedBuilding[] = [
    { id: 'b904', type: 'bed', x: 10, z: 10, y: 0, rot: 0 },
    { id: 'b905', type: 'bed', x: 1000, z: 1000, y: 7, rot: 0, world: 'template-01' },
    { id: 'b906', type: 'stonewall', x: fenwick.x + 30, z: fenwick.z, y: 2, rot: 0, world: RUINS, siegeOf: 'reed_wolves' },
  ];
  function claimed(x: number, z: number, groundY: number) {
    useGameStore.setState({ claimedWorlds: { [RUINS]: { x, z, groundY } }, buildings: [...elsewhere, ...built(x, z, groundY)] });
    game().markSaved(game().saveMark());
  }

  beforeEach(() => { game().newGame(HERO); });
  afterEach(() => { unmountGround(); });

  it('out of reach: it is brought to the feet of whoever sells the deed there, with all he built on it, once', () => {
    const [x, z] = [fenwick.x + 35 * 14, fenwick.z - 20 * 14]; // out on the plain behind the mountains
    claimed(x, z, 0);
    const before = game().buildings;
    game().bringPlotIn(RUINS);
    expect([game().claimedWorlds[RUINS], game().buildings === before]).toEqual([{ x, z, groundY: 0 }, true]); // not before the ground lies

    mountGround(RUINS, plate(fenwick.x, 2, fenwick.z, 90));
    game().bringPlotIn(RUINS);
    expect(game().claimedWorlds[RUINS]).toEqual({ x: expect.closeTo(fenwick.x, 6), z: expect.closeTo(fenwick.z, 6), groundY: 2 });
    const { x: nx, z: nz } = game().claimedWorlds[RUINS];
    expect(game().buildings).toEqual([...elsewhere, ...built(nx, nz, 2).map((b) => ({ ...b, x: expect.closeTo(b.x, 6), z: expect.closeTo(b.z, 6) }))]);
    expect(game().buildings.slice(0, 3)).toEqual(elsewhere);
    expect([game().dirty, game().notifications.at(-1)?.text]).toEqual([true, expect.stringContaining('The Old Ruins')]);

    const after = game();
    game().bringPlotIn(RUINS);
    expect([game().buildings === after.buildings, game().claimedWorlds === after.claimedWorlds]).toEqual([true, true]);
  });

  it('within reach, or none claimed: nothing moves and nothing is written', () => {
    mountGround(RUINS, plate(fenwick.x, 2, fenwick.z, 90));
    claimed(fenwick.x + 50, fenwick.z + 20, 2);
    const before = game();
    for (const world of [RUINS, 'template-01', 'challenge-1']) game().bringPlotIn(world);
    expect([game().buildings === before.buildings, game().claimedWorlds === before.claimedWorlds, game().dirty]).toEqual([true, true, false]);
  });
});
