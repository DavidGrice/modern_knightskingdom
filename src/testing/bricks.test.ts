// The questions a test asks of laid bricks find what is wrong with them.
import { describe, expect, it } from 'vitest';
import { heap, BRICKS } from '@/game/brickwork/lay';
import { solidsOf } from '@/game/brickwork/solid';
import type { Brick } from '@/game/data/builds';
import { mulberry32 } from '@/lib/rng';
import { clashes, falling, walkFrom } from './bricks';

const ONE = 'basic/00_l300500', at = (x: number, up: number, z: number): Brick => ({ what: ONE, at: [x, up, z], colour: '#888888' });

describe('laid bricks', () => {
  it('may lie beside and on each other, and not in one another', () => {
    expect(clashes([at(0.5, 0, 0.5), at(1.5, 0, 0.5), at(0.5, 3, 0.5)])).toEqual([]);
    expect(clashes([at(0.5, 0, 0.5), at(1, 1, 0.5)])).toEqual([`${ONE} at 0.5 0 0.5 / ${ONE} at 1 1 0.5`]);
  });

  it('fall if nothing holds them, be it from above', () => {
    const beam: Brick = { what: 'basic/12_l301000', at: [0.5, 6, 2], colour: '#888888' }, post = [at(0.5, 0, 0.5), at(0.5, 3, 0.5)];
    expect(falling([...post, beam, at(0.5, 3, 3.5)])).toEqual([]); // (the last hangs under the beam's far end)
    expect(falling([...post, at(0.5, 7, 0.5), at(1.5, 3, 0.5)])).toEqual([`${ONE} at 0.5 7 0.5`, `${ONE} at 1.5 3 0.5`]);
  });

  it('stop whoever walks, but for a step', () => {
    const area = { x: -10, z: -10, w: 20, d: 20 }, wall = (courses: number) => heap(BRICKS, { x: -10, z: 0, w: 20, d: 2 }, 0, courses, ['#888888'], mulberry32(1), () => true);
    const past = (courses: number) => walkFrom(solidsOf(wall(courses), { x: 0, z: 0 }), area, { x: 0, z: 8 });
    expect([past(1)(0, 1), past(1)(0, -8)]).toEqual([expect.closeTo(0.42, 6), 0]);
    expect([past(2)(0, 1), past(2)(0, -8), past(2)(5, 6)]).toEqual([undefined, undefined, 0]);
  });
});
