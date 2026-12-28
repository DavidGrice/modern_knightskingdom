import { describe, expect, it } from 'vitest';
import { COLOUR_NAMES, LIVERIES, PAINTS } from './colours';
import { DYE_ROWS } from './dyes';
import { PALETTE_SWATCHES } from './minifigs';

const ALL = [...PALETTE_SWATCHES, ...DYE_ROWS.flatMap(({ swatches }) => swatches)];
const inOrder = (numbers: readonly number[]) => [...numbers].sort((a, b) => a - b);

describe('the colours of limbs', () => {
  it('have a name each, those that come with a dye too, and no two the same one', () => {
    expect(inOrder(Object.keys(COLOUR_NAMES).map(Number))).toEqual(inOrder(ALL));
    expect(new Set(Object.values(COLOUR_NAMES)).size).toBe(ALL.length);
  });

  it('lie side by side for whoever picks them: those anybody may have, each of them once', () => {
    expect(inOrder(PAINTS)).toEqual(inOrder(PALETTE_SWATCHES));
  });

  it('go together in liveries that anybody can put on, and that can be told from one another', () => {
    for (const { name, armColor, handColor, hipColor, legColor } of LIVERIES) {
      expect([armColor, handColor, hipColor, legColor].filter((number) => !PAINTS.includes(number)), name).toEqual([]);
    }
    const looks = LIVERIES.map(({ name: _, ...worn }) => Object.values(worn).join());
    expect([new Set(looks).size, new Set(LIVERIES.map(({ name }) => name)).size]).toEqual([LIVERIES.length, LIVERIES.length]);
  });
});
