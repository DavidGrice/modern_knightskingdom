// The weapons the player can take in hand, melee and ranged.

/** Wave 7 · melee is no longer just "the sword or your fists". Mirrors the
 *  existing `rangedWeapon` sub-selector's shape exactly rather than inventing
 *  a second convention for the same job. */
export type MeleeWeaponId = 'sword' | 'halberd' | 'spear';

/** All of them in one list, in the order they hang on the belt, go round by the one key and lie on the number keys (each has a
 *  key of its own, an action of its own name in keybinds.ts). */
export const WEAPON_SLOTS = ['sword', 'halberd', 'spear', 'crossbow', 'longbow'] as const;

export type WeaponSlot = (typeof WEAPON_SLOTS)[number];
export const isWeapon = (kind: string): kind is WeaponSlot => WEAPON_SLOTS.includes(kind as WeaponSlot);

/** What each does that the others do not, told to whoever has just taken it in hand: the one thing they cannot see from the
 *  weapon itself ({attack}, {block}: what they press for it, inputMode.ts). */
export const WEAPON_WAYS: Readonly<Record<WeaponSlot, string>> = {
  sword: 'Your third hit in a row knocks a foe down',
  halberd: 'Slow, but one swing hits every foe in front of you',
  spear: 'The longest reach. On a galloping horse it hits twice as hard',
  crossbow: 'Hold {block} to aim',
  longbow: 'Hold {attack} to draw, let go to shoot',
};

/** which sub-selector a slot writes: `meleeWeapon` or `rangedWeapon` */
export function isMeleeSlot(k: WeaponSlot): k is MeleeWeaponId {
  return k === 'sword' || k === 'halberd' || k === 'spear';
}
