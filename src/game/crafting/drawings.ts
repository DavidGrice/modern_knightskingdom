// The royal drawings, by which the finest weapon of each kind is made, and which of them one wins of whom.
import type { ItemId } from '../types';
import type { BossId } from '../bossEncounter';
import type { WeaponSlot } from '../data/weapons';

/** What each of the three has in their hoard or their saddlebags, that which they part with first: one each time they are beaten. */
const HOARDS: Readonly<Record<BossId, readonly WeaponSlot[]>> = {
  dragon: ['spear', 'longbow', 'crossbow', 'sword', 'halberd'],
  blackDragon: ['sword', 'crossbow', 'longbow', 'halberd', 'spear'],
  cedric: ['halberd', 'sword', 'spear', 'crossbow', 'longbow'],
};

/** ...and in what order the riddles of the First Builders give them (store/slices/placesSlice.ts) */
const BUILDERS: readonly WeaponSlot[] = ['longbow', 'sword', 'spear', 'halberd', 'crossbow'];

/** the drawing that a royal one of its kind is made by */
export const royalFor = (kind: WeaponSlot) => `royal_${kind}` as const;

/** The drawing one wins of `boss`: the first of theirs that one has not got; null when one has them all. */
export const drawingOf = (boss: BossId | 'builders', has: Partial<Record<ItemId, number>>): ItemId | null => (
  (boss === 'builders' ? BUILDERS : HOARDS[boss]).map(royalFor).find((drawing) => !has[drawing]) ?? null
);
