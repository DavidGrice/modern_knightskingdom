// The royal drawings: whoever beats a boss gets one that they lack, and by and by all of them.
import { describe, expect, it } from 'vitest';
import type { BossId } from '../bossEncounter';
import { ITEMS } from '../data/items';
import { WEAPON_SLOTS } from '../data/weapons';
import type { ItemId } from '../types';
import { drawingOf, royalFor } from './drawings';

const BOSSES = ['dragon', 'blackDragon', 'cedric'] as const satisfies readonly BossId[];

describe('the drawing one wins', () => {
  it('is another of each boss at first', () => {
    expect(BOSSES.map((boss) => drawingOf(boss, {}))).toEqual(['royal_spear', 'royal_sword', 'royal_halberd']);
  });

  it('is always one that one lacks, until one has all five of them, whomever one beats', () => {
    for (const boss of BOSSES) {
      const has: Partial<Record<ItemId, number>> = {};
      for (let drawing = drawingOf(boss, has); drawing; drawing = drawingOf(boss, has)) {
        expect(has[drawing]).toBeUndefined();
        has[drawing] = 1;
      }
      expect([boss, Object.keys(has).sort()]).toEqual([boss, WEAPON_SLOTS.map(royalFor).sort()]);
    }
  });

  it('is a thing with a name', () => {
    expect(WEAPON_SLOTS.map((kind) => ITEMS[royalFor(kind)].name)).toEqual(WEAPON_SLOTS.map((kind) => `Royal ${kind[0].toUpperCase()}${kind.slice(1)} Drawing`));
  });
});
