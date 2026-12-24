import { describe, expect, it } from 'vitest';
import { bearingOf, CARDINALS, stripAt } from './compassStrip';

/** the cardinals in the order they are read across the strip, facing `yaw` */
const across = (yaw: number) => CARDINALS
  .map(([name, bearing]) => ({ name, at: stripAt(yaw, bearing) }))
  .filter((c) => c.at !== null)
  .sort((a, b) => a.at! - b.at!)
  .map((c) => c.name)
  .join(' ');

describe('the compass strip', () => {
  it('reads as a compass does: east is to the right of north, west to its left', () => {
    expect(across(0)).toBe('W N E');
    expect(across(-Math.PI / 2)).toBe('N E S'); // facing east
    expect(across(Math.PI)).toBe('E S W');
    expect(across(Math.PI / 2)).toBe('S W N');
  });

  it('puts what you face in the middle, what is on your right to the right of it, and nothing for what is behind', () => {
    const north = bearingOf(0, -10), east = bearingOf(10, 0), southEast = bearingOf(10, 10), south = bearingOf(0, 10);
    expect(stripAt(0, north)).toBe(0.5);
    expect(stripAt(0, east)).toBeCloseTo(0.5 + 1 / 3);
    expect(stripAt(0, southEast)).toBeCloseTo(1);
    expect(stripAt(0, south)).toBeNull();
    // turning right (a falling yaw) brings what was on the right to the middle, and moves what was ahead to the left
    expect(stripAt(-Math.PI / 2, east)).toBeCloseTo(0.5);
    expect(stripAt(-Math.PI / 2, north)).toBeCloseTo(0.5 - 1 / 3);
  });
});
