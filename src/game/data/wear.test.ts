import { describe, expect, it } from 'vitest';
import { MELEE } from './melee';
import { repairCostFor } from './recipes';
import { WEAR_KEYS, inUse, newInUse, wornItems } from './wear';

describe('what wears', () => {
  it('is every tool and every weapon a swing wears — and the workbench can mend each of them, for something', () => {
    expect(WEAR_KEYS).toEqual(['axe', 'pickaxe', 'fishing_rod', ...Object.keys(MELEE)]);
    for (const key of WEAR_KEYS) {
      expect(wornItems({ [key]: 1 }, { [key]: 0 }), key).toEqual([{ key, item: key, condition: 0 }]);
      expect(Object.keys(repairCostFor(key, [])), key).not.toHaveLength(0);
    }
  });

  it('is mended whatever tier of a weapon is in hand, and named by it', () => {
    expect(wornItems({ sword_forged: 1 }, { sword: 40 })).toEqual([{ key: 'sword', item: 'sword_forged', condition: 40 }]);
    expect(wornItems({ halberd: 1, halberd_crested: 1 }, { halberd: 0 })).toEqual([{ key: 'halberd', item: 'halberd_crested', condition: 0 }]);
    expect(wornItems({ sword_legendary: 1, axe: 1 }, { sword: 99.4, axe: 12 }).map((w) => w.item)).toEqual(['axe', 'sword_legendary']);
  });

  it('is not offered while as good as new, nor when it is no longer owned', () => {
    expect(wornItems({ axe: 1, sword: 1 }, { sword: 100 })).toEqual([]);
    expect(wornItems({ sword: 0 }, { sword: 10, spear: 10 })).toEqual([]);
    expect([inUse('spear', {}), inUse('spear', { spear: 1 }), inUse('pickaxe', { pickaxe: 0 })]).toEqual([null, 'spear', null]);
  });
});

describe('a new tool', () => {
  it('is as good as new, whatever state the last was in', () => {
    expect(newInUse({ sword: 0, axe: 30 }, 'axe')).toEqual({ sword: 0, axe: 100 });
  });

  it('leaves the conditions as they are when nothing was worn, or it is no tool', () => {
    const worn = { sword: 20, axe: 100 };
    for (const item of ['axe', 'pickaxe', 'sword', 'sword_forged', 'longbow', 'plank'] as const) expect(newInUse(worn, item)).toBe(worn);
  });
});
