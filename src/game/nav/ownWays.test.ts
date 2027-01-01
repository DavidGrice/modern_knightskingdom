// The player's own people find their way through his gates and doors, be they shut or not, and never straight through a wall as long
// as there is a way for them.
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { piece } from '@/testing/foe';
import { getNavGrid, navSteer, rebuildNav } from '../navgrid';
import { roomFor } from '../solidGeometry';
import { solidsIn, solidsToOwnPeople } from '../solids';
import { useGameStore } from '../store/gameStore';
import type { PlacedBuilding } from '../types';
import { LET_THROUGH, type NavAgent } from './steering';

const AT = { x: 40, z: -40 };
/** a yard 20 m wide, walled all round, with `way` in the middle of its south side */
function yard(way: string, rot: 0 | 2 = 0): PlacedBuilding[] {
  const wide = way === 'gate' ? 4 : 2, sides: PlacedBuilding[] = [];
  const wall = (id: string, x: number, z: number, turned: 0 | 1) => sides.push(piece(id, 'wall', AT.x + x, AT.z + z, { rot: turned }));
  for (let a = -9; a <= 9; a += 2) {
    wall(`n${a}`, a, -10, 0);
    wall(`w${a}`, -10, a, 1);
    wall(`e${a}`, 10, a, 1);
  }
  for (let a = wide / 2 + 1; a <= 10; a += 2) for (const s of [-1, 1]) wall(`s${s * a}`, s * a, 10, 0);
  return [...sides, piece('way', way, AT.x, AT.z + 10, { rot })];
}
const build = (buildings: PlacedBuilding[], gateOpen: Record<string, boolean> = {}) => {
  begin({ nodes: [], villagers: [], buildings, gateOpen });
  rebuildNav();
};
/** Walks from a to b as one of his people does. How long that took (seconds), how long they stood, and how much of the way they
 *  were in something solid, other than in the leaf that they open. */
function walk(a: { x: number; z: number }, b: { x: number; z: number }) {
  const who: NavAgent = { id: 'w', own: true, x: AT.x + a.x, z: AT.z + a.z }, to = { x: AT.x + b.x, z: AT.z + b.z };
  const solids = solidsToOwnPeople(null)();
  let t = 0, stood = 0, inStone = 0;
  for (; t < 120; t += 1 / 30) {
    const { nx, nz, dist } = navSteer(who, to.x, to.z, 1 / 30);
    if (dist < 0.4) break;
    who.x += nx * 1.1 / 30;
    who.z += nz * 1.1 / 30;
    if (!nx && !nz) stood += 1 / 30;
    if (!roomFor(solids, [], who.x, who.z, { r: 0.3, low: 0.6, high: 1.7 })) inStone += 1 / 30;
  }
  return { t, stood, inStone };
}

beforeEach(() => { begin({ nodes: [], villagers: [], buildings: [] }); });

describe('the ways of the player\'s own people', () => {
  it.each([['gate', true], ['gate', false], ['door', true], ['door', false]] as const)('lead through a %s that stands open (%s)', (way, open) => {
    for (const rot of [0, 2] as const) {
      build(yard(way, rot), { way: open });
      for (const [a, b] of [[{ x: 0, z: 0 }, { x: 0, z: -18 }], [{ x: 7, z: 16 }, { x: -6, z: -5 }], [{ x: -15, z: 0 }, { x: -7, z: 0 }]]) {
        for (let n = 0; n < 12; n++) expect(walk(a, b), JSON.stringify([rot, a, b])).toEqual({ t: expect.any(Number), stood: 0, inStone: 0 });
        expect(walk(a, b).t).toBeLessThan(75);
      }
    }
    // and nobody else's do, if it is shut
    expect(!!getNavGrid(null).findPath(AT.x, AT.z, AT.x, AT.z - 18, 1e6)).toBe(way === 'gate' && open);
  });

  it('are none through a window, nor where there is neither gate nor door: they wait a while, and are let through then', () => {
    for (const way of ['window', 'wall']) {
      build(yard(way), { way: false });
      const { t, stood } = walk({ x: 0, z: 0 }, { x: 0, z: -18 });
      expect(stood).toBeGreaterThan(LET_THROUGH - 0.1);
      expect(stood).toBeLessThan(LET_THROUGH + 1);
      expect(t).toBeLessThan(30);
    }
  });

  it('are the ways of one who needs more room too, as the merchant does with his team', () => {
    build(yard('gate'), { way: false });
    const his = solidsToOwnPeople(null)(), m: NavAgent = { id: 'm', own: true, wide: true, x: AT.x, z: AT.z };
    for (let t = 0; t < 60; t += 1 / 30) {
      const { nx, nz, dist } = navSteer(m, AT.x, AT.z + 20, 1 / 30);
      if (dist < 0.4) break;
      m.x += nx / 30;
      m.z += nz / 30;
      expect(roomFor(his, [], m.x, m.z, { r: 0.3, low: 0.6, high: 1.7 })).toBe(true);
    }
    expect(Math.hypot(m.x - AT.x, m.z - AT.z - 20)).toBeLessThan(0.5);
  });

  it('are made of the very same solids while nothing is shut', () => {
    build(yard('gate'), { way: true });
    expect(solidsToOwnPeople(null)()).toBe(solidsIn(null));
    useGameStore.setState({ gateOpen: { way: false } });
    expect(solidsToOwnPeople(null)()).not.toBe(solidsIn(null));
    expect(game().gateOpen.way).toBe(false);
  });

  it('are found quickly', () => {
    build(yard('door'));
    const from = performance.now();
    for (let i = 0; i < 20; i++) getNavGrid(null).findOwnWay(AT.x, AT.z, AT.x - 30 - i, AT.z + 60);
    const own = performance.now() - from;
    for (let i = 0; i < 5; i++) getNavGrid(null).findOwnWay(-150, -150 - i, 150, 150);

    expect(own / 20).toBeLessThan(60);
  });
});
