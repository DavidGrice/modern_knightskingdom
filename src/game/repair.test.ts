// What a bill and what one has mean for each other.
import { describe, expect, it } from 'vitest';
import { billText, missingText, timesOver } from './repair';

describe('a bill', () => {
  it('can be paid so many times over: by what there is least of for it', () => {
    expect(timesOver({ iron_bar: 2, wood: 1 }, { iron_bar: 9, wood: 7 })).toBe(4);
    expect(timesOver({ iron_bar: 2, wood: 1 }, { iron_bar: 9, wood: 3 })).toBe(3);
    expect(timesOver({ iron_bar: 2, wood: 1 }, { iron_bar: 9 })).toBe(0);
  });

  it('is said, and so is what is lacking for it', () => {
    expect(billText({ stone: 8, iron_bar: 1 })).toBe('8 Stone, 1 Iron Bar');
    expect(missingText({ stone: 8, iron_bar: 1 }, { stone: 4 })).toBe('4 more Stone and 1 more Iron Bar');
    expect(missingText({ stone: 8 }, { stone: 8 })).toBe('');
  });
});
