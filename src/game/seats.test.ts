// The seats at the long tables: where each is, and which of them anybody can sit down on.
import { beforeEach, describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import { BUILDABLE_BY_ID } from './data/buildables';
import { seatOf, seatsAt } from './seats';
import { KEEP_SITE_ID, siteById, siteSocketWorld } from './sites/sites';
import { useGameStore } from './store/gameStore';
import type { PlacedBuilding } from './types';
import { setWaterworks } from './waterworks';

const TABLE: PlacedBuilding = { id: 't1', type: 'long_table', x: 20, z: 10, rot: 0, built: 1 };
const [WIDE, , DEEP] = BUILDABLE_BY_ID.long_table.size;
/** so far from the middle of a table a wall stands too near to its bench */
const near = WIDE / 2 + 0.5;
const seats = (...buildings: PlacedBuilding[]) => {
  useGameStore.setState({ buildings });
  return seatsAt(buildings).map(({ table, nth }) => `${table.id}:${nth}`);
};

beforeEach(() => {
  begin({ nodes: [] });
  return () => setWaterworks([]);
});

it('a seat is on a bench, looks to the table, and is got to from behind it, however the table stands', () => {
  for (const yaw of [0, Math.PI / 2, 0.7]) for (const nth of [0, 1, 2, 3]) {
    const table = { ...TABLE, yaw }, seat = seatOf(table, nth), look = [-Math.sin(seat.yaw), -Math.cos(seat.yaw)];
    // (how far a spot is from the middle of the table, across it)
    const across = ({ x, z }: { x: number; z: number }) => (x - TABLE.x) * Math.cos(yaw) - (z - TABLE.z) * Math.sin(yaw);
    expect(Math.abs(across(seat))).toBeLessThan(WIDE / 2);
    expect(Math.abs(across(seat.from))).toBeGreaterThan(WIDE / 2 + 0.38);
    expect(Math.sign(across(seat.from))).toBe(Math.sign(across(seat)));
    expect(Math.abs(across({ x: seat.x + look[0], z: seat.z + look[1] }))).toBeCloseTo(Math.abs(Math.abs(across(seat)) - 1), 6);
    expect(Math.hypot(seat.x - TABLE.x, seat.z - TABLE.z)).toBeLessThan(Math.hypot(WIDE, DEEP) / 2);
    expect(seat.y).toBeCloseTo(0.42, 2);
  }
});

describe('there is a seat', () => {
  it('for four at each table at home that is built, one table after the other', () => {
    expect(seats(TABLE, { ...TABLE, id: 't2', x: 40 })).toEqual(['t1:0', 't1:1', 't1:2', 't1:3', 't2:0', 't2:1', 't2:2', 't2:3']);
    expect(seats({ ...TABLE, built: 0.5 }, { ...TABLE, id: 't2', world: 'template-04' })).toEqual([]);
  });

  it('only where there is room behind the bench: not before a wall, nor back to back with the next bench', () => {
    const wall = (x: number): PlacedBuilding => ({ id: `w${x}`, type: 'palisade', x, z: TABLE.z, rot: 1, built: 1 });
    expect(seats(TABLE, wall(TABLE.x - near))).toEqual(['t1:1', 't1:3']);
    expect(seats(TABLE, wall(TABLE.x - near), wall(TABLE.x + near))).toEqual([]);
    expect(seats(TABLE, { ...wall(TABLE.x - near), built: 0 }, { ...wall(TABLE.x + near), world: 'template-04' })).toHaveLength(4);
    expect(seats(TABLE, { ...TABLE, id: 't2', x: TABLE.x + 4 })).toEqual(['t1:0', 't1:2', 't2:1', 't2:3']);
    expect(seats(TABLE, { ...TABLE, id: 't2', x: TABLE.x + 5 })).toHaveLength(8);
  });

  it('nor before the wall of the castle, at the edge of a ditch, or by a tree', () => {
    useGameStore.setState({ keep: { ...game().keep!, x: 0, z: 0, parts: { n: 'wall_low' }, built: { n: 1 } } });
    const { x, z } = siteSocketWorld(siteById(game(), KEEP_SITE_ID)!, 'n')!, before: PlacedBuilding = { ...TABLE, rot: 1, x, z: z - 1.2 - near };
    const some = seats(before);
    expect(some).toHaveLength(2);
    useGameStore.setState({ keep: { ...game().keep!, built: { n: 0.5 } } });
    expect(seats(before)).toHaveLength(4);
    setWaterworks([{ id: 'w', x: TABLE.x + near + 1, z: TABLE.z, halfX: 1, halfZ: 4, paid: 0 }]);
    expect(seats(TABLE)).toEqual(['t1:0', 't1:2']);
    setWaterworks([]);
    useGameStore.setState({ nodes: [{ id: 'a', kind: 'tree', x: TABLE.x - near - 0.5, z: TABLE.z - DEEP / 4, scale: 1, yaw: 0, hitsLeft: 3, respawnAt: null }] });
    expect(seats(TABLE)).toHaveLength(3);
  });

  it('for four at a table of any size', () => {
    for (const scale of [0.5, 0.8, 2]) expect(seats({ ...TABLE, scale })).toHaveLength(4);
  });
});
