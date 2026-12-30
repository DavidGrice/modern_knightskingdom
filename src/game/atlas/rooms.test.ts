// The places within walls on a map: a room, the Crypt, the arena.
import { describe, expect, it } from 'vitest';
import { cornersOf, isWithin, pieceOf, type Built, type Land } from '@/lib/land';
import { POOLS, TOWERS, WALLS } from '../brickwork/arena';
import { standsAt } from '../data/buildables';
import { INTERIORS, pocketFor } from '../data/interiors';
import { ARENA_ORIGIN, ARENA_RADIUS } from '../data/worlds';
import type { DungeonLayout } from '../dungeon';
import type { PlacedBuilding } from '../types';
import { arenaLand, cryptLand, roomLand } from './rooms';

const kinds = (land: Land, x: number, z: number) => pieceOf(land, { minX: x - 60, maxX: x + 60, minZ: z - 60, maxZ: z + 60 });
const many = ({ built }: Land, kind: Built['kind']) => built.filter((one) => one.kind === kind);
const isIn = (one: Built, x: number, z: number) => isWithin(cornersOf(one), x, z);

describe('a room on its map', () => {
  it.each(Object.keys(INTERIORS))('has a floor, four walls round it, a door to the north and what stands in it: %s', (type) => {
    const room = { id: `one ${type}`, type, x: 0, z: 0, rot: 0 } as PlacedBuilding, land = roomLand(room), { x, z } = pocketFor(type, room.id), { halfX, halfZ } = INTERIORS[type], piece = kinds(land, x, z);
    for (const [u, v] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) expect(piece.kindAt(x + u * halfX, z + v * halfZ)).toBe('floor');
    expect(piece.kindAt(x + halfX + 3, z)).toBe('none');
    const walls = many(land, 'wall'), [door, ...more] = many(land, 'gate');
    expect([walls.length, more.length]).toEqual([4, 0]);
    for (const [u, v] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) expect(walls.some((wall) => isIn(wall, x + u * (halfX + 0.5), z + v * (halfZ + 0.5)))).toBe(true);
    expect([door.x, door.z < z - halfZ]).toEqual([x, true]);
    // nothing of it is drawn past the walls
    for (const one of many(land, 'brick')) expect(Math.max(Math.abs(one.x - x) - halfX, Math.abs(one.z - z) - halfZ)).toBeLessThan(0.5);
    expect(roomLand(room)).toBe(land);
  });
});

describe('the Crypt on its map', () => {
  it('is its chambers and the ways between them, with their walls, and nothing before it is laid out', () => {
    const layout = {
      rooms: [{ cx: 4200, cz: 4200, halfX: 8, halfZ: 6 }, { cx: 4240, cz: 4200, halfX: 5, halfZ: 5 }], corridors: [{ x0: 4208, x1: 4235, z0: 4198, z1: 4202 }],
      walls: [{ x: 4200, z: 4194, rot: 0 }, { x: 4192, z: 4200, rot: 1 }], wallStyle: 'mc005',
    } as unknown as DungeonLayout, land = cryptLand(layout), piece = kinds(land, 4220, 4200);
    expect([[4200, 4200], [4220, 4200], [4240, 4204], [4220, 4210]].map(([x, z]) => piece.kindAt(x, z))).toEqual(['floor', 'floor', 'floor', 'none']);
    expect(many(land, 'wall').map(({ x, z }) => [x, z])).toEqual(layout.walls.map((wall) => { const { x, z } = standsAt({ ...wall, type: 'mc005' }); return [x, z]; }));
    expect(cryptLand(null)).toMatchObject({ beyond: 'none', patches: [], built: [] });
  });
});

describe('the arena on its map', () => {
  const { x: ox, z: oz } = ARENA_ORIGIN;
  it('is the floor of its ring, with all of its walls and towers and the gate in the south', () => {
    const FLOORS = { earth: 'earth', water: 'water', snow: 'snow', lava: 'rock' } as const;
    for (const env of ['earth', 'water', 'snow', 'lava'] as const) {
      const land = arenaLand(env), piece = kinds(land, ox, oz);
      expect([piece.kindAt(ox, oz), piece.kindAt(ox + ARENA_RADIUS - 1, oz), piece.kindAt(ox + ARENA_RADIUS + 12, oz)]).toEqual([FLOORS[env], FLOORS[env], 'none']);
      expect([many(land, 'wall').length, many(land, 'tower').length]).toEqual([WALLS.flat().length, TOWERS.length]);
      const [gate, ...more] = many(land, 'gate');
      expect([more.length, Math.round(gate.x - ox), gate.z > oz + ARENA_RADIUS]).toEqual([0, 0, true]);
      for (const one of [...many(land, 'wall'), ...many(land, 'tower')]) expect(Math.hypot(one.x - ox, one.z - oz)).toBeGreaterThan(ARENA_RADIUS);
    }
  });

  it('has pools of lava in the burning one, and in no other', () => {
    const lava = (env: 'earth' | 'water' | 'snow' | 'lava') => arenaLand(env).patches.filter(({ kind }) => kind === 'lava');
    expect(lava('lava')).toHaveLength(POOLS.length);
    expect([lava('earth'), lava('water'), lava('snow')]).toEqual([[], [], []]);
    expect(kinds(arenaLand('lava'), ox, oz).kindAt(ox + POOLS[0].x, oz + POOLS[0].z)).toBe('lava');
  });
});
