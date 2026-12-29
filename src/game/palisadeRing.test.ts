// A ring of palisades round a yard, laid by the squares of the grid as it looks right from above: that it keeps out whoever it
// is there to keep out. Two of them cross at one of its corners, or more, by how the squares fall.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { collide } from './playerPhysics/collide';
import { floorUnder } from './playerPhysics/floor';
import { fortState, insideWalls, refreshFort } from './fort';
import { batterable } from './enemyAi/targeting';
import { navReachable, rebuildNav } from './navgrid';
import { sizeFor } from './data/buildables';
import { restacked } from './stacks';
import { useGameStore } from './store/gameStore';
import { wallSnap } from './walls';
import type { CharacterConfig, PlacedBuilding, Size } from './types';

const HERO: CharacterConfig = { name: 'Test', headDonor: 'x', bodyDonor: 'x', armColor: 0, handColor: 0, legColor: 0, hipColor: 0 };
const game = () => useGameStore.getState();
/** where they stood in saves from before it was built of stakes (lib/pieceSizes.v4.json), when one was half as high */
const WERE: Record<string, Size> = { palisade: [4, 1.6, 0.5], stable: [6, 4.6, 6] };

/** a side of the ring: its back or left on the line `at` of the grid, from -6 to 6 */
const side = (at: number, rot: 0 | 1): [number, number, 0 | 1][] => [-4, 0, 4].map((along) => {
  const across = at + sizeFor('palisade', 0)[1] / 2;
  return rot ? [across, along, rot] : [along, across, rot];
});
const NORTH = side(-6, 0), SOUTH = side(6, 0), WEST = side(-6, 1), EAST = side(6, 1);

/** they are laid one after the other, each up where the build view says it goes */
const lay = (pieces: [number, number, 0 | 1][]): PlacedBuilding[] => {
  useGameStore.setState({ buildings: [] });
  for (const [x, z, rot] of pieces) {
    const { y, valid } = game().evalPlacement('palisade', x, z, rot);
    expect(valid, `${x}, ${z}`).toBe(true);
    useGameStore.setState({ buildings: [...game().buildings, { id: `b${game().buildings.length}`, type: 'palisade', x, z, rot, y, built: 1, world: null }] });
  }
  return game().buildings;
};
/** whoever walks from far outside every side and corner of it straight to its middle: whether any of them gets there */
const walkedInto = (): boolean => Array.from({ length: 48 }, (_, i) => i / 48 * 2 * Math.PI).some((way) => {
  let x = Math.sin(way) * 12, z = Math.cos(way) * 12, y = 0;
  for (let step = 0; step < 200; step++) {
    ({ nx: x, nz: z } = collide(game(), false, { x, y, z }, x - Math.sin(way) * 0.08, z - Math.cos(way) * 0.08));
    y = floorUnder(game(), x, z, y, false).y;
  }
  return Math.max(Math.abs(x), Math.abs(z)) < 5;
});
const raidersGetIn = (): boolean => {
  rebuildNav();
  return navReachable(0, -20, 0, 0);
};

beforeEach(() => {
  vi.spyOn(audio, 'play').mockImplementation((() => null) as never);
  game().newGame(HERO);
  useGameStore.setState({ nodes: [], landTier: 3, buildings: [], gateOpen: {}, keep: null, sites: [], notify: vi.fn() } as never);
});

describe('a ring of palisades', () => {
  it('is shut at every corner, in whatever order its sides are laid', () => {
    for (const sides of [[NORTH, SOUTH, WEST, EAST], [WEST, EAST, NORTH, SOUTH], [EAST, SOUTH, WEST, NORTH]]) {
      expect(lay(sides.flat()).map(({ y }) => y)).toEqual(Array(12).fill(0));
      expect([raidersGetIn(), walkedInto()]).toEqual([false, false]);
      refreshFort(true);
      expect(fortState.enclosed).toBe(true);
    }
    // (with one of them gone they do get in: or it would prove nothing)
    lay([...NORTH, ...SOUTH, ...WEST, ...EAST].slice(0, 11));
    expect([raidersGetIn(), walkedInto()]).toEqual([true, true]);
  });

  it('is shut in a save in which a corner stood on the other', () => {
    const stood = lay([...NORTH, ...SOUTH, ...WEST, ...EAST]).map((b) => (b.x < -5 && b.z === -4 ? { ...b, y: 1.6 } : b));
    expect(stood.filter(({ y }) => y).length).toBe(1);
    const now = restacked(stood, WERE);
    expect(now.map(({ y }) => y)).toEqual(Array(12).fill(0));
    // ...and so is one of two courses, one on the other all round
    const upper = stood.map((b): PlacedBuilding => ({ ...b, id: `${b.id}+`, y: b.y! + 1.6 }));
    expect(restacked([...stood, ...upper], WERE).map(({ y }) => y)).toEqual([...Array(12).fill(0), ...Array(12).fill(3.2)].map((v) => expect.closeTo(v, 6)));
    useGameStore.setState({ buildings: now });
    expect([raidersGetIn(), walkedInto()]).toEqual([false, false]);
  });

  it('still takes a second course on the first, but not one laid crosswise over it', () => {
    lay(NORTH);
    const [[x, z]] = NORTH, high = game().evalPlacement('palisade', x, z, 0);
    expect(high).toEqual({ y: expect.closeTo(3.2, 6), valid: true });
    expect(game().evalPlacement('palisade', x + 2, z, 0).y).toBeCloseTo(3.2, 6);
    expect(game().evalPlacement('palisade', x, z, 1)).toEqual({ y: 0, valid: true });
    expect(game().evalPlacement('stonewall', x, z, 1).y).toBeCloseTo(3.2, 6);
  });

  it('may have a stable in one side of it, that the walls meet, and that raiders batter', () => {
    const [long, deep] = sizeFor('stable', 0), stable: PlacedBuilding = { id: 'b99', type: 'stable', x: 0, z: 6 + deep / 2, y: 0, rot: 0, built: 1, world: null };
    const fence = (x: number): PlacedBuilding => ({ id: `f${x}`, type: 'palisade', x, z: 6 + 0.2, y: 0, rot: 0, built: 1, world: null });
    useGameStore.setState({ buildings: [...lay([...NORTH, ...WEST, ...EAST]), stable, fence(-long / 2 - 2), fence(long / 2 + 2)] });
    refreshFort(true);
    expect([fortState.enclosed, insideWalls(0, 0), batterable(game(), stable)]).toEqual([true, true, true]);
    expect(raidersGetIn()).toBe(false);
    const wide = sizeFor('stonewall', 0)[0];
    expect(wallSnap('stonewall', 0, (long + wide) / 2 + 0.5, stable.z, [stable], null)).toMatchObject({ x: expect.closeTo((long + wide) / 2, 6), z: stable.z });
  });
});
