// Where a wall in hand goes, in the build view, when there is another near the cursor.
import { describe, expect, it } from 'vitest';
import { sizeFor } from './data/buildables';
import type { PlacedBuilding } from './types';
import { wallSnap } from './walls';

const stands = (type: string, x: number, z: number, over: Partial<PlacedBuilding> = {}): PlacedBuilding => (
  { id: `${type} ${x} ${z}`, type, x, z, rot: 0, built: 1, ...over }
);
const [LONG, DEEP] = sizeFor('stonewall', 0), [WIDE] = sizeFor('gate', 0);

describe('a wall in hand', () => {
  const wall = stands('stonewall', 10, 20);
  const to = (type: string, x: number, z: number, among = [wall], rot: 0 | 1 = 0) => wallSnap(type, rot, x, z, among, null);

  it('joins the end of one that is near, flush with it and in one line', () => {
    const [x, z] = [10 + LONG / 2 + WIDE / 2, 20];
    expect(to('gate', x + 1.2, z - 0.8)).toEqual({ x, z, toId: wall.id });
    expect(to('gate', 10 - (x - 10) + 0.4, z)).toEqual({ x: 10 - (x - 10), z, toId: wall.id });
    // ...and the middle of its side, turned square to it
    expect(to('stonewall', 10.5, 20 + DEEP / 2 + LONG / 2 - 1, [wall], 1)).toEqual({ x: 10, z: 20 + DEEP / 2 + LONG / 2, toId: wall.id });
  });

  it('goes by the grid where none is near: in another world, too far, or no wall', () => {
    const x = 10 + LONG / 2 + WIDE / 2;
    expect(to('gate', x + 1.6, 20)).toBeNull();
    expect(to('gate', x, 20, [{ ...wall, world: 'template-01' }])).toBeNull();
    expect(to('gate', x, 20, [stands('barrel', 10, 20)])).toBeNull();
    expect(to('barrel', x, 20)).toBeNull();
  });

  it('joins the nearest, if it could join two', () => {
    const near = stands('stonewall', 10 + LONG + WIDE + 1, 20);
    expect(to('gate', 10 + (LONG + WIDE) / 2 + 0.2, 20, [near, wall])!.toId).toBe(wall.id);
    expect(to('gate', 10 + (LONG + WIDE) / 2 + 0.8, 20, [near, wall])!.toId).toBe(near.id);
  });

  it('goes on top of the one that the cursor is over, and not beside it, however little ground that takes', () => {
    for (const type of ['door', 'gate']) {
      const one = stands(type, 10, 20), [w, d] = sizeFor(type, 0);
      expect(d, 'a piece less deep than how far a wall looks for another').toBeLessThan(1.8);
      for (const [x, z] of [[10, 20], [10 + w / 2 - 0.05, 20], [10, 20 + d / 2 - 0.05], [10, 20 - d / 2 + 0.05]]) expect(to(type, x, z, [one]), type).toBeNull();
      expect(to(type, 10, 20 + d / 2 + 0.05, [one])).toEqual({ x: 10, z: 20 + d, toId: one.id });
    }
    // (turned, it lies the other way)
    const turned = stands('gate', 10, 20, { rot: 1 });
    expect(to('gate', 10, 21.9, [turned], 1)).toBeNull();
    expect(to('gate', 10.9, 20, [turned], 1)).toEqual({ x: 10 + sizeFor('gate', 1)[0], z: 20, toId: turned.id });
  });
});
