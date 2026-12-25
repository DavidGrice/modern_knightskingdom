import { describe, expect, it } from 'vitest';
import { isBuilt, isDoorLike, standsOpen, type PlacedBuilding } from './world';

const piece = (built?: number): PlacedBuilding => ({ id: 'b1', type: 'wall', x: 0, z: 0, rot: 0, built });

describe('isBuilt', () => {
  it('treats a missing `built` as finished (a pre-Phase-19 save)', () => {
    expect(isBuilt(piece(undefined))).toBe(true);
  });
  it('is true only once construction reaches 1', () => {
    expect(isBuilt(piece(0))).toBe(false);
    expect(isBuilt(piece(0.999))).toBe(false);
    expect(isBuilt(piece(1))).toBe(true);
  });
});

describe('isDoorLike', () => {
  it('covers exactly the pieces that seal when shut and open to pass', () => {
    for (const t of ['gate', 'door', 'window']) expect(isDoorLike(t)).toBe(true);
    for (const t of ['wall', 'tower', 'stockpile', '']) expect(isDoorLike(t)).toBe(false);
  });
});

describe('standsOpen', () => {
  it('is what a gate, a door or a window does until somebody shuts it, and again once it is opened', () => {
    for (const type of ['gate', 'door', 'window']) {
      const b = { id: 'b1', type };
      expect([{}, { b2: false }, { b1: true }, { b1: false }].map((gateOpen) => standsOpen(b, gateOpen as Record<string, boolean>))).toEqual([true, true, true, false]);
    }
  });
  it('is what nothing else ever does', () => {
    for (const type of ['wall', 'gatehouse_arch', 'gatehouse']) expect(standsOpen({ id: 'b1', type }, { b1: true })).toBe(false);
  });
});
