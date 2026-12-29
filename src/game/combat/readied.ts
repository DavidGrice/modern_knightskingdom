'use client';
// Which of the player's weapons is in their hands, and how another gets there: by its own key, by the one that goes through
// them all, from the satchel, or by a finger on the belt.
import { audio } from '@/lib/audio';
import { memoLast } from '@/lib/memo';
import { useGameStore } from '../store/gameStore';
import type { ItemId } from '../types';
import { MELEE, RUNES, ownsMeleeSlot } from '../data/melee';
import { numbersOf, type Numbers } from '../crafting/numbers';
import { inHand, type Piece } from '../crafting/pieces';
import { WEAPON_SLOTS, isMeleeSlot, type MeleeWeaponId, type WeaponSlot } from '../data/weapons';
import { combatState } from './state';

/** Whether there is anything to take in hand under `slot`: a melee weapon of any tier (forging one uses up the one before).
 *  The sword's place is never empty: without a sword it is the player's bare fists. */
export const ownsWeapon = (slot: WeaponSlot, stock: Partial<Record<ItemId, number>>): boolean =>
  slot === 'sword' || (isMeleeSlot(slot) ? ownsMeleeSlot(slot, stock) : (stock[slot] ?? 0) > 0);

const owned = (slot: WeaponSlot): boolean => ownsWeapon(slot, useGameStore.getState().inventory);

/** the melee weapon readied, while the player has it: else the sword, or the fists that stand for it */
export const activeMelee = (): MeleeWeaponId => (owned(combatState.meleeWeapon) ? combatState.meleeWeapon : 'sword');

/** the ranged weapon readied, if the player has one (whether or not there is anything to shoot with it) */
export const activeRanged = (): 'crossbow' | 'longbow' | null =>
  combatState.weapon === 'ranged' && owned(combatState.rangedWeapon) ? combatState.rangedWeapon : null;

/** what the player fights with now */
export const weaponInHand = (): WeaponSlot => activeRanged() ?? activeMelee();

// (asked every frame: how fast the player's figure swings goes by them)
const numbersOfPiece = memoLast((piece: Piece & { kind: WeaponSlot }, rune: boolean) => numbersOf(piece, { condition: piece.condition, rune }));

/** The numbers of the player's own weapon under `slot`, as it was made and as worn as it is; null when it is bare fists. */
export function numbersInHand(slot: WeaponSlot): Numbers | null {
  const { pieces, inventory } = useGameStore.getState(), piece = inHand(pieces, slot), rune = RUNES[slot];
  return piece && numbersOfPiece(piece, !!rune && (inventory[rune] ?? 0) > 0);
}

/** the seconds from one blow or shot with it to the next */
export const cooldownOf = (slot: WeaponSlot): number => (numbersInHand(slot) ?? MELEE.sword).cd;

/** Take a weapon in hand. That breaks off a bow half drawn, an aim taken and a run of blows. Whoever has no such weapon is
 *  told so; when they may do it at all (not in a window, not while the game rests) is the caller's to know. */
export function readyWeapon(slot: WeaponSlot): void {
  if (!owned(slot)) {
    useGameStore.getState().notify(`You have no ${slot} yet.`);
    return;
  }
  const before = weaponInHand();
  if (isMeleeSlot(slot)) Object.assign(combatState, { weapon: 'melee', meleeWeapon: slot });
  else Object.assign(combatState, { weapon: 'ranged', rangedWeapon: slot });
  if (slot === before) return;
  Object.assign(combatState, { aiming: false, drawStart: 0, comboCount: 0 });
  audio.play('brick_connect', 0.5);
}

/** the next weapon the player has, in the order of WEAPON_SLOTS and round again: none, if they have no other */
export function nextWeapon(): WeaponSlot | undefined {
  const at = WEAPON_SLOTS.indexOf(weaponInHand());
  return [...WEAPON_SLOTS.slice(at + 1), ...WEAPON_SLOTS.slice(0, at)].find(owned);
}

/** ...taken in hand */
export function cycleWeapon(): void {
  const next = nextWeapon();
  if (next) readyWeapon(next);
}
