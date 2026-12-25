// A castle's gate between two runs of wall, open and shut: who gets through it, and what does.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findPath, hasLineOfSight, navBlocked, rebuildNav } from './navgrid';
import { collide } from './playerPhysics/collide';
import { PLAYER_RADIUS } from './data/world';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding } from './types';

const game = () => useGameStore.getState();
const AT = { x: 40, z: -30 };
/** it is as wide as two squares of the grid, and to either side of it goes on 24 m of wall */
const wall: PlacedBuilding[] = [
  { id: 'g', type: 'gate', ...AT, rot: 0, built: 1 },
  ...[-1, 1].flatMap((side) => [6, 14, 22].map((off): PlacedBuilding => ({ id: `w${side * off}`, type: 'mc006', x: AT.x + side * off, z: AT.z, rot: 0, built: 1 }))),
];
const grid = () => rebuildNav(game().buildings);
/** the player goes north through it, starting so far to the side of its middle: how far they get, from its middle */
function through(side: number): number {
  let x = AT.x + side, z = AT.z + 4;
  for (let i = 0; i < 120; i++) ({ nx: x, nz: z } = collide(game(), false, { x, y: 0, z }, x, z - 0.07));
  return z - AT.z;
}
beforeEach(() => useGameStore.setState({ buildings: wall, nodes: [], gateOpen: {}, destination: null }));
afterEach(() => {
  useGameStore.setState({ buildings: [], gateOpen: {} });
  grid();
});

describe("a castle's gate that stands open", () => {
  it('lets the player through between its posts, and not through them', () => {
    // (3.2 m wide: somebody is clear of either post by as much as they are wide)
    for (const side of [0, 1.6 - PLAYER_RADIUS - 0.02, -1.6 + PLAYER_RADIUS + 0.02]) expect(through(side), `${side}`).toBeLessThan(-4);
    for (const side of [1.7, -1.8]) expect(through(side), `${side}`).toBeCloseTo(0.4 + PLAYER_RADIUS, 6);
  });

  it('is the way that whoever is outside finds, and is seen and shot through', () => {
    grid();
    expect([navBlocked(AT.x, AT.z), navBlocked(AT.x - 1.8, AT.z), navBlocked(AT.x + 1.8, AT.z)]).toEqual([false, true, true]);
    const way = findPath(AT.x, AT.z + 8, AT.x, AT.z - 8)!;
    for (const { x } of way.filter(({ z }) => Math.abs(z - AT.z) < 1)) expect(Math.abs(x - AT.x)).toBeLessThan(1.6);
    expect(way.every(({ x }) => Math.abs(x - AT.x) < 3)).toBe(true); // and not all the way round
    const sees = (x: number, y: number) => hasLineOfSight(AT.x + x, y, AT.z + 5, AT.x + x, y, AT.z - 5);
    expect([sees(0, 1.2), sees(1.5, 1.2), sees(1.7, 1.2), sees(0, 4.6)]).toEqual([true, true, false, false]); // (not through a post, or the wall over it)
  });
});

describe('...and one that is shut', () => {
  beforeEach(() => game().toggleGate('g'));

  it('stops everybody and every shot, until it is opened again', () => {
    for (const side of [0, 1, -1]) expect(through(side), `${side}`).toBeCloseTo(0.08 + PLAYER_RADIUS, 6);
    grid();
    expect(navBlocked(AT.x, AT.z)).toBe(true);
    const round = findPath(AT.x, AT.z + 8, AT.x, AT.z - 8);
    expect(round === null || round.some(({ x }) => Math.abs(x - AT.x) > 25)).toBe(true);
    expect(hasLineOfSight(AT.x, 1.2, AT.z + 5, AT.x, 1.2, AT.z - 5)).toBe(false);
    game().toggleGate('g');
    grid();
    expect([navBlocked(AT.x, AT.z), hasLineOfSight(AT.x, 1.2, AT.z + 5, AT.x, 1.2, AT.z - 5)]).toEqual([false, true]);
    expect(through(0)).toBeLessThan(-4);
  });
});
