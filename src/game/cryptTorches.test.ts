import { afterEach, expect, it } from 'vitest';
import { FAR, torchesOf } from './cryptTorches';
import { generateDungeonLayout, resetDungeon } from './dungeon';

afterEach(resetDungeon);
const HALVES = [4, 8, 12], ROOMS = HALVES.flatMap((halfX) => HALVES.map((halfZ) => ({ halfX, halfZ })));

it('nobody in a room is far from a torch, and there are no more of them than that takes', () => {
  expect(ROOMS.map((room) => torchesOf(room).length)).toEqual([2, 2, 3, 2, 4, 5, 3, 5, 6]);
  for (const room of ROOMS) {
    const torches = torchesOf(room);
    for (let x = 0.5 - room.halfX; x < room.halfX; x++) {
      for (let z = 0.5 - room.halfZ; z < room.halfZ; z++) expect(Math.min(...torches.map(([a, b]) => Math.hypot(a - x, b - z))), `${room.halfX} ${room.halfZ}: ${x} ${z}`).toBeLessThanOrEqual(FAR);
    }
  }
});

it('none stands in a way out, or where a room keeps what it is for', () => {
  for (let n = 0; n < 40; n++) {
    const { rooms, corridors } = generateDungeonLayout();
    // (a lamp of the world has a number up to 63)
    expect(rooms.reduce((many, room) => many + torchesOf(room).length, 0)).toBeLessThan(40);
    for (const room of rooms) {
      for (const [x, z] of torchesOf(room)) {
        expect(Math.hypot(x, z)).toBeGreaterThan(2.4);
        // the middle of the way, two metres to each side
        for (const { x0, x1, z0, z1 } of corridors) {
          const [dx, dz] = [Math.abs(room.cx + x - (x0 + x1) / 2), Math.abs(room.cz + z - (z0 + z1) / 2)];
          expect(Math.min(dx, dz) < 2 && Math.max(dx, dz) < 6).toBe(false);
        }
      }
    }
  }
});
