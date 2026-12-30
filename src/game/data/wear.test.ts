import { describe, expect, it } from 'vitest';
import { begin, game } from '@/testing/session';
import type { ItemId } from '../types';
import { MELEE } from './melee';
import { repairCostFor } from './recipes';
import { WEAR_KEYS, inUse, newInUse, wornItems } from './wear';

/** whoever has so much in their satchel */
const having = (inventory: Partial<Record<ItemId, number>>) => {
  begin();
  game().addItems(inventory);
  return game();
};

describe('what wears', () => {
  it('is every tool and every weapon a swing wears — and the workbench can mend each of them, for something', () => {
    expect(WEAR_KEYS).toEqual(['axe', 'pickaxe', 'fishing_rod', ...Object.keys(MELEE)]);
    for (const key of WEAR_KEYS) {
      expect(wornItems(having({ [key]: 1 }), { [key]: 0 }), key).toMatchObject([{ key, item: key, condition: 0 }]);
      expect(Object.keys(repairCostFor(key, [])), key).not.toHaveLength(0);
    }
  });

  it('is mended whatever it was made by and of, and called what it is', () => {
    expect(wornItems(having({ sword_forged: 1 }), { sword: 40 })).toEqual([{ key: 'sword', item: 'sword_forged', name: 'Forged Sword', condition: 40 }]);
    expect(wornItems(having({ halberd: 1, halberd_crested: 1 }), { halberd: 0 })).toMatchObject([{ key: 'halberd', item: 'halberd_crested', condition: 0 }]);
    expect(wornItems(having({ sword_legendary: 1, axe: 1 }), { sword: 99.4, axe: 12 }).map(({ name }) => name)).toEqual(['Woodcutter Axe', 'Legendary Sword']);
  });

  it('is the one that the player has chosen to use, whatever else they have', () => {
    having({ sword: 1, sword_crested: 1 });
    game().takeInHand(game().pieces.find(({ plan }) => plan === 'base')!.id);
    expect(wornItems(game(), { sword: 40 })).toMatchObject([{ item: 'sword', name: 'Knight Sword' }]);
  });

  it('is not offered while as good as new, nor when it is no longer owned', () => {
    expect(wornItems(having({ axe: 1, sword: 1 }), { sword: 100 })).toEqual([]);
    expect(wornItems(having({}), { sword: 10, spear: 10 })).toEqual([]);
    expect([inUse('spear', having({})), inUse('spear', having({ spear: 1 }))?.name, inUse('pickaxe', having({}))]).toEqual([null, 'Spear', null]);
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
