import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audio } from '@/lib/audio';
import { WEAPON_SLOTS } from '../data/weapons';
import { useGameStore } from '../store/gameStore';
import type { ItemId } from '../types';
import { activeMelee, activeRanged, cycleWeapon, ownsWeapon, readyWeapon, weaponInHand } from './readied';
import { combatState } from './state';

let notes: string[] = [];
let sounds: string[] = [];
const has = (stock: Partial<Record<ItemId, number>>) => useGameStore.setState({ inventory: stock as never });
/** what is in hand after each of so many presses of the key that goes through them all */
const round = (presses: number) => Array.from({ length: presses }, () => { cycleWeapon(); return weaponInHand(); });

beforeEach(() => {
  notes = [];
  sounds = [];
  useGameStore.setState({ inventory: {} as never, notify: (text) => { notes.push(text); } });
  Object.assign(combatState, { weapon: 'melee', meleeWeapon: 'sword', rangedWeapon: 'crossbow', aiming: false, drawStart: 0, comboCount: 0 });
  vi.spyOn(audio, 'play').mockImplementation((name) => { sounds.push(name); return null; });
});
afterEach(() => vi.restoreAllMocks());

describe('what the player can take in hand', () => {
  it('is a weapon of any tier they have, whether or not there is anything to shoot with it, and always the sword or their fists', () => {
    const owned = (stock: Partial<Record<ItemId, number>>) => WEAPON_SLOTS.filter((slot) => ownsWeapon(slot, stock)).join(' ');
    expect(owned({})).toBe('sword');
    expect(owned({ sword_legendary: 1, halberd_forged: 1 })).toBe('sword halberd');
    expect(owned({ spear: 1, crossbow: 1, longbow: 1 })).toBe('sword spear crossbow longbow');
    expect(owned({ halberd: 0, crossbow: 0, bolt: 20 } as never)).toBe('sword');
  });

  it('is in their hands no longer once it is gone', () => {
    has({ halberd: 1, longbow: 1 });
    readyWeapon('halberd');
    expect([activeMelee(), weaponInHand()]).toEqual(['halberd', 'halberd']);
    has({ longbow: 1 });
    expect([activeMelee(), weaponInHand()]).toEqual(['sword', 'sword']);
    readyWeapon('longbow');
    expect([activeRanged(), weaponInHand()]).toEqual(['longbow', 'longbow']);
    has({});
    expect([activeRanged(), weaponInHand()]).toEqual([null, 'sword']);
  });
});

describe('taking a weapon in hand', () => {
  it('by its name: it is there, with one click of bricks', () => {
    has({ spear: 1, crossbow: 1, halberd: 1 });
    for (const slot of ['spear', 'crossbow', 'halberd', 'sword'] as const) {
      readyWeapon(slot);
      expect(weaponInHand()).toBe(slot);
    }
    expect(sounds).toEqual(['brick_connect', 'brick_connect', 'brick_connect', 'brick_connect']);
    expect(notes).toEqual([]);
  });

  it('one they have not got stays away, and they are told so', () => {
    readyWeapon('longbow');
    readyWeapon('halberd');
    expect([weaponInHand(), sounds]).toEqual(['sword', []]);
    expect(notes).toEqual(['You have no longbow yet.', 'You have no halberd yet.']);
  });

  it('breaks off what was begun with the one before; the one already there goes on with it', () => {
    has({ longbow: 1 });
    readyWeapon('longbow');
    const begun = { aiming: true, drawStart: 12_000, comboCount: 2 };
    Object.assign(combatState, begun);
    readyWeapon('longbow');
    expect(combatState).toMatchObject(begun);
    readyWeapon('sword');
    expect(combatState).toMatchObject({ aiming: false, drawStart: 0, comboCount: 0 });
    expect(sounds).toHaveLength(2);
  });

  it('stays the one meant, though its place is held by the fists for now', () => {
    // (the halberd is put away in the armory and taken out again: it was never given up)
    has({ halberd: 1 });
    readyWeapon('halberd');
    has({});
    readyWeapon('sword'); // the fists are in hand already, but now they are what is meant
    has({ halberd: 1 });
    expect(weaponInHand()).toBe('sword');
  });

  it('by the key that goes through them all: the next one they have, round and round, and nothing with only one', () => {
    has({ sword: 1, spear: 1, longbow: 1 });
    expect(round(4)).toEqual(['spear', 'longbow', 'sword', 'spear']);
    has({ sword: 1, crossbow: 1 });
    expect(round(3)).toEqual(['crossbow', 'sword', 'crossbow']);
    readyWeapon('sword');
    has({ sword: 1 });
    sounds = [];
    expect([round(2), sounds]).toEqual([['sword', 'sword'], []]);
  });
});
