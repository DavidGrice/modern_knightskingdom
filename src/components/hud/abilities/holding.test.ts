import { describe, expect, it } from 'vitest';
import type { Laid } from '@/game/mosaic/mosaic';
import { canTurn, landingAt, landingOn, sizeOf } from './holding';

// (three stones side by side: tables.test.ts has every plate)
const three = { id: 'farming.1', turn: 0 };

describe('a plate that one holds', () => {
  it('is as wide and high as it is turned', () => {
    expect(sizeOf(three)).toEqual([3, 1]);
    expect(sizeOf({ ...three, turn: 1 })).toEqual([1, 3]);
    expect(sizeOf({ id: 'nothing', turn: 0 })).toEqual([0, 0]);
  });

  it('can be turned, but an emblem stands upright', () => {
    expect(canTurn('farming.1')).toBe(true);
    expect(canTurn('emblem.lion')).toBe(false);
  });
});

describe('where it would land', () => {
  const [wide, high] = sizeOf(three);
  /** the pointer over the middle of the plate if that lay with its corner there */
  const over = (laid: Laid, x: number, y: number) => landingAt('knight', laid, three, x + wide / 2, y + high / 2);

  it('is right under the pointer where there is room', () => {
    expect(over({}, 3, 2)).toEqual({ spot: [3, 2, 0], gone: [] });
    expect(over({}, 3.3, 1.8)).toEqual({ spot: [3, 2, 0], gone: [] });
  });

  it('is a stone further where it would stick out or another plate lies', () => {
    expect(over({}, -.7, 0)).toEqual({ spot: [0, 0, 0], gone: [] });
    const { spot, gone } = over({ 'combat.1': [3, 2, 0] }, 3, 2);
    expect(gone).toEqual([]);
    expect(spot).not.toEqual([3, 2, 0]);
    expect(Math.hypot(spot[0] - 3, spot[1] - 2)).toBeLessThan(1.5);
  });

  it('is on top of others where there is nothing free that near, and they give way', () => {
    const full: Laid = { 'combat.1': [1, 2, 0], 'combat.2': [4, 1, 0], 'building.2': [2, 1, 0], 'mining.4': [2, 3, 0], 'woodcutting.4': [4, 3, 0], 'smithing.4': [0, 3, 0], 'building.4': [2, 0, 0], 'mining.1': [5, 2, 0] };
    const { gone } = landingOn('knight', full, three, [2, 2, 0]);
    expect(gone!.length).toBeGreaterThan(0);
  });

  it('says so where it would stick out over the rim', () => {
    expect(landingOn('knight', {}, three, [0, 9, 0]).gone).toBeNull(); // (the point of the shield)
    expect(landingAt('knight', {}, three, -6, 4).gone).toBeNull();
  });

  it('may be where the plate lies already', () => {
    expect(landingOn('knight', { 'farming.1': [3, 2, 0] }, three, [3, 2, 0]).gone).toEqual([]);
  });
});
