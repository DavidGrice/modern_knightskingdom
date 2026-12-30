// Floors that are laid in a place told in metres: each stud of it once, and nothing beyond it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateDungeonLayout } from '../dungeon';
import { cryptFloor, farFrom, plotsOf, roseIn, roundFloor, STUD } from './floors';
import { PLATES, studsUnder } from './lay';
import type { Brick } from '../data/builds';

const studsOf = (bricks: readonly Brick[]) => bricks.flatMap(studsUnder).map(([x, z]) => `${x} ${z}`);

afterEach(() => { vi.restoreAllMocks(); });

describe('the floor of the Crypt', () => {
  it.each([0.1, 0.35, 0.6, 0.85])('covers its rooms and corridors, each stud once (%f)', (dug) => {
    vi.spyOn(Math, 'random').mockReturnValue(dug);
    const layout = generateDungeonLayout(), bricks = cryptFloor(layout), laid = studsOf(bricks), { rooms, corridors } = plotsOf(layout);
    expect([rooms.length, corridors.length]).toEqual([layout.rooms.length, layout.corridors.length]);
    expect(new Set(laid).size).toBe(laid.length);
    const has = new Set(laid), wanted = new Set<string>();
    for (const { x0, z0, x1, z1 } of [...rooms, ...corridors]) {
      for (let x = Math.floor(x0 / STUD); x * STUD < x1; x++) {
        for (let z = Math.floor(z0 / STUD); z * STUD < z1; z++) {
          const [a, b] = [(x + 0.5) * STUD, (z + 0.5) * STUD];
          if (a >= x0 && a < x1 && b >= z0 && b < z1) wanted.add(`${x} ${z}`);
        }
      }
    }
    expect(wanted.size).toBe(has.size);
    expect([...wanted].filter((stud) => !has.has(stud))).toEqual([]);
    expect(bricks.every(({ at }) => at[1] === -1)).toBe(true); // (people stand on 0)
    expect(cryptFloor(layout)).toBe(bricks);
  });

  it('is of other colors where it is to the death than where one comes in', () => {
    const layout = generateDungeonLayout(), bricks = cryptFloor(layout), { rooms } = plotsOf(layout);
    const colours = (which: number) => new Set(bricks.filter(({ at: [x, , z] }) => {
      const { x0, z0, x1, z1 } = rooms[which];
      return x * STUD > x0 && x * STUD < x1 && z * STUD > z0 && z * STUD < z1;
    }).map(({ colour }) => colour));
    const [entry, boss] = [layout.rooms.findIndex(({ isEntry }) => isEntry), layout.rooms.findIndex(({ isBoss }) => isBoss)].map(colours);
    expect([entry.size, boss.size]).toEqual([3, 8]); // (five of them the rose's)
    expect([...entry].filter((colour) => boss.has(colour))).toEqual([]);
  });

  it('has a rose in the middle of the last chamber, round and whole but for a few stones, however small that is', () => {
    for (let i = 0; i < 20; i++) {
      const layout = generateDungeonLayout(), { rooms } = plotsOf(layout), at = layout.rooms.findIndex(({ isBoss }) => isBoss);
      const { x0, z0, x1, z1 } = rooms[at], middle = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, radius = roseIn(layout.rooms[at]);
      expect(radius).toBeLessThanOrEqual(Math.min(x1 - x0, z1 - z0) / 2);
      const under = new Map(cryptFloor(layout).flatMap((brick) => studsUnder(brick).map(([x, z]) => [`${x} ${z}`, { far: farFrom(x, z, middle), colour: brick.colour }] as const)));
      const within = [...under.values()].filter(({ far }) => far < radius), laid = within.filter(({ colour }) => !['#5a2e2e', '#673636', '#4e2727'].includes(colour!));
      expect(laid.length / within.length).toBeGreaterThan(0.86);
      expect(laid.length / within.length).toBeLessThan(0.99);
      expect(within.filter(({ far, colour }) => far < radius * 0.19 && colour === '#b8922e').length).toBeGreaterThan(5);
      expect([...under.values()].filter(({ far, colour }) => far > radius && ['#a3262a', '#33503a'].includes(colour!))).toEqual([]);
    }
  });
});

it('is round, as far as it is told', () => {
  const laid = roundFloor(PLATES, 5, ['#888888'], (x) => x >= 0).flatMap(studsUnder), wide = Math.ceil(5 / STUD);
  expect(laid.every(([x, z]) => x >= 0 && farFrom(x, z) < 5)).toBe(true);
  const all = Array.from({ length: wide * 2 * wide }, (_, i) => [i % wide, Math.floor(i / wide) - wide]).filter(([x, z]) => farFrom(x, z) < 5);
  expect(laid).toHaveLength(all.length);
});
