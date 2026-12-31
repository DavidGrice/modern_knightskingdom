// What a piece does for somebody who fights beside the player, a guard or Tam. How strong they are is their own (defenders.ts,
// companion.ts); a weapon adds what sets it apart from a plain iron one, and armor what its metal keeps off (guard.ts). They have no
// stamina, and in their hands nothing goes blunt, so what a metal or a grip does about that is only for the player.
import type { Bite } from '../combat/bite';
import type { DefenderLoadout, Villager } from '../types';
import { LOADOUT_KIND } from '../data/villagers';
import { isMeleeSlot } from '../data/weapons';
import { standard, type Design, type Plan } from './designs';
import { guardOf, through, type Strike } from './guard';
import { numbersOf, type Numbers } from './numbers';
import { heldBy, isWeaponPiece, suitOf, type Piece, type Weapon } from './pieces';

export interface Wielded {
  /** how many times as hard they strike with it */
  times: number;
  /** how long they need from one blow to the next: so many times as long as ever */
  pace: number;
  /** what it takes along to where it lands, and the health it gives back */
  weapon: Bite & Pick<Numbers, 'heal'>;
}

const plain = (kind: Design['kind'], plan: Plan): Numbers => numbersOf({ ...standard(kind, plan), metal: 'iron' });

/** What `design` does in their hands beside a plain iron one by the drawing `beside`: its own, where that has been counted already. */
export function wielded(design: Design, beside: Plan = 'base'): Wielded {
  const own = numbersOf(design), other = plain(design.kind, beside), { undead, pierce, burn, slow, leap, venom, grim, heal } = own;
  return { times: own.dmg / other.dmg, pace: own.cd / other.cd, weapon: { undead, pierce, burn, slow, leap, venom, grim, heal } };
}

/** the weapon that they fight with, as it was made; null for bare hands */
export function weaponOf(pieces: readonly Piece[], who: string, loadout: DefenderLoadout | undefined): Weapon | null {
  const it = loadout ? heldBy(pieces, who, LOADOUT_KIND[loadout]) : null;
  return it && isWeaponPiece(it) ? it : null;
}

const known = new WeakMap<Weapon, Wielded>();
/** What a guard's weapon does in their hands. How fine a sword or a halberd is counts already (defenders.ts's defenderStrike);
 *  of a crossbow that says nothing, so it counts here. */
export function guardWields(pieces: readonly Piece[], { id, loadout }: Pick<Villager, 'id' | 'loadout'>): Wielded | null {
  const it = weaponOf(pieces, id, loadout);
  if (!it) return null;
  if (!known.has(it)) known.set(it, wielded(it, isMeleeSlot(it.kind) ? it.plan : 'base'));
  return known.get(it)!;
}

/** how much of a blow or a shot comes through what somebody has on, by what it is made of */
export const comesThrough = (pieces: readonly Piece[], who: string, strike: Strike): number => through(guardOf(Object.values(suitOf(pieces, who))), strike);
