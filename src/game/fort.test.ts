// Whether the walls are closed: by what a person can walk through, wherever on the homestead they stand, and however they are turned.
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { heightOf, MAX_LAND_TIER, sizeFor } from './data/buildables';
import { collide } from './playerPhysics/collide';
import { fortState, insideWalls, refreshFort } from './fort';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding } from './types';

const WALL = 'mc006', CORNER = 'mc001', [LONG] = sizeFor(WALL, 0);
let n = 0;
const piece = (type: string, x: number, z: number, more: Partial<PlacedBuilding> = {}): PlacedBuilding => ({ id: `p${n++}`, type, x, z, y: 0, rot: 0, built: 1, world: null, ...more });
/** four walls and four corners round (x, z): sixteen meters each way */
const ring = (x: number, z: number): PlacedBuilding[] => [
  piece(WALL, x, z - 6), piece(WALL, x, z + 6, { rot: 2 }), piece(WALL, x - 6, z, { rot: 1 }), piece(WALL, x + 6, z, { rot: 3 }),
  ...[[-6, -6], [6, -6], [6, 6], [-6, 6]].map(([dx, dz]) => piece(CORNER, x + dx, z + dz)),
];
const closed = (buildings: PlacedBuilding[]) => {
  useGameStore.setState({ buildings });
  refreshFort();
  return fortState.enclosed;
};

beforeEach(() => begin({ nodes: [], buildings: [], keep: null, sites: [], gateOpen: {}, landTier: MAX_LAND_TIER }));

describe('the walls are closed', () => {
  it('round the middle of the homestead, and just as well round another place on it', () => {
    for (const [x, z] of [[0, 0], [-20, -20], [14, -12]]) {
      expect(closed(ring(x, z)), `${x}, ${z}`).toBe(true);
      expect([insideWalls(x, z), insideWalls(x, z - 12), fortState.ring]).toEqual([true, false, 8]);
      expect(closed(ring(x, z).slice(1)), `${x}, ${z}`).toBe(false);
      expect(insideWalls(x, z)).toBe(false);
    }
  });

  it('but not by a little pen away from the middle', () => {
    const pen = (x: number, z: number) => [piece('palisade', x, z - 2), piece('palisade', x, z + 2), piece('palisade', x - 2, z, { rot: 1 }), piece('palisade', x + 2, z, { rot: 1 })];
    expect([closed(pen(0, 0)), closed(pen(-20, -20))]).toEqual([true, false]);
  });

  it('unless a gap is left that one can walk through', () => {
    const [north, ...others] = ring(0, 0);
    /** whether anybody gets in who walks straight at that side, somewhere along it */
    const walkedInto = () => Array.from({ length: 321 }, (_, i) => -8 + i * 0.05).some((from) => {
      let x = from, z = -11;
      for (let step = 0; step < 120; step++) ({ nx: x, nz: z } = collide(game(), false, { x, y: 0, z }, x, z + 0.08));
      return Math.abs(x) < 5 && z > -4;
    });
    const told: boolean[] = [];
    for (const by of [0, 0.1, 0.2, 0.3, 0.6, 0.8, 1, 1.4]) {
      told.push(closed([{ ...north, x: -by }, ...others]));
      expect(walkedInto(), `${by} m`).toBe(!told.at(-1));
    }
    expect([told[0], told.at(-2), told.at(-1)]).toEqual([true, false, false]);
  });

  it('nor by a wall that is turned out of line, which leaves such a gap', () => {
    const [north, ...others] = ring(0, 0);
    expect(closed([{ ...north, yaw: 0.05 }, ...others])).toBe(true);
    expect(closed([{ ...north, yaw: 0.9 }, ...others])).toBe(false);
    // ...and four freely turned walls are a ring if they meet
    const turn = Math.PI / 4, away = LONG / 2;
    const diamond = [0, 1, 2, 3].map((q) => piece('palisade', Math.sin(turn + q * Math.PI / 2) * away, Math.cos(turn + q * Math.PI / 2) * away, { yaw: turn + q * Math.PI / 2, scale: 2, rot: ((q + 1) % 4) as 0 }));
    expect(closed(diamond)).toBe(true);
    expect(closed(diamond.slice(1))).toBe(false);
  });

  it('at a corner where two of them are laid crosswise, the one over the end of the other', () => {
    // (each is as deep as its walk hangs out, so they are laid two by two over one another's ends)
    const sides: [number, number, 0 | 1][] = [[0, -3, 0], [0, 3, 0], [-3, 0, 1], [3, 0, 1]];
    for (const type of [WALL, 'stonewall', 'mc005']) {
      useGameStore.setState({ buildings: [] });
      for (const [x, z, rot] of sides) {
        const { y, valid } = game().evalPlacement(type, x, z, rot);
        expect([y, valid], `${type} ${x}, ${z}`).toEqual([0, true]);
        useGameStore.setState({ buildings: [...game().buildings, piece(type, x, z, { rot, y })] });
      }
      expect(closed(game().buildings), type).toBe(true);
    }
    // a second course goes on the first as ever, and a wall of stakes on both
    expect(game().evalPlacement(WALL, 0, -3, 0).y).toBeCloseTo(heightOf('mc005'), 6);
    expect(game().evalPlacement('palisade', 0, -3, 1).y).toBeCloseTo(heightOf('mc005'), 6);
  });

  it('nor by one that stands up on others, with a way in under it', () => {
    const [north, ...others] = ring(0, 0);
    expect(closed([{ ...north, y: heightOf(WALL) }, ...others])).toBe(false);
  });

  it('is not worked out again while somebody builds at another piece', () => {
    const all = ring(0, 0);
    expect(closed(all)).toBe(true);
    fortState.area = -1; // (what is worked out again is written anew)
    expect(closed([...all, piece('hut', 0, 20, { built: 0.5 })])).toBe(true);
    expect(fortState.area).toBe(-1);
    expect(closed([...all, piece(WALL, 0, 20)])).toBe(true);
    expect(fortState.area).toBeGreaterThan(100);
  });
});
