'use client';
// What somebody at the forge has in mind: the weapon they are deciding on, and what it is to be made of, one they have or
// nothing. What it takes and why it cannot be made is said by game/crafting/forge.ts, and it is made in the store.
import { useState } from 'react';
import { readyWeapon, weaponInHand } from '@/game/combat';
import { seatsIn, standard, type Design } from '@/game/crafting/designs';
import { offerFor, type Offer, type Stock } from '@/game/crafting/forge';
import type { Jewel } from '@/game/crafting/jewels';
import { SATCHEL, designOf, inHand, isWeaponPiece, type Weapon } from '@/game/crafting/pieces';
import { RUNES } from '@/game/data/melee';
import type { WeaponSlot } from '@/game/data/weapons';
import { useGameStore } from '@/game/store/gameStore';

/** what one decides on, one after the other */
export type Choice = 'weapon' | 'drawing' | 'metal' | 'grip' | 'jewels' | 'element';
/** `from`: the id of the weapon it is made of. `to` may have more jewels than there is room for just now: whoever only looks at
 *  another metal has them all again when they go back. */
interface Mind { to: Design; from?: string }

export interface Forging {
  /** which of them they are at */
  choosing: Choice;
  choose: (what: Choice) => void;
  /** the weapon they are deciding on */
  to: Design;
  /** the one of theirs that it is made of; null: it is a new one */
  from: Weapon | null;
  /** all of that kind that they have, the one in use first */
  own: Weapon[];
  offer: Offer;
  /** what is in their satchel */
  has: Stock;
  /** whether what they have of this kind is enchanted */
  rune: boolean;
  /** whether they stand at a forge */
  here: boolean;
  /** begins with the one of this kind that they use, or with a new one if they have none */
  pick: (kind: WeaponSlot) => void;
  /** begins anew, with one of theirs or (null) with nothing */
  begin: (from: Weapon | null) => void;
  /** (a drawing or a metal with room for fewer jewels: the last ones are left out) */
  change: (what: Partial<Pick<Design, 'plan' | 'metal' | 'grip' | 'element'>>) => void;
  /** (where there is no more room, in place of the last) */
  set: (jewel: Jewel) => void;
  takeOut: (place: number) => void;
  make: () => void;
  /** the one of its kind that they use from now on, and have in hand */
  use: (one: Weapon) => void;
}

const beginWith = (kind: WeaponSlot, one: Weapon | null): Mind => (one ? { to: designOf(one), from: one.id } : { to: standard(kind, 'base') });
const fitting = (to: Design): Design => ({ ...to, jewels: to.jewels.slice(0, seatsIn(to)) });

export function useForging(): Forging {
  const pieces = useGameStore((s) => s.pieces), inventory = useGameStore((s) => s.inventory), unlocks = useGameStore((s) => s.unlocks);
  const xp = useGameStore((s) => s.xp), here = useGameStore((s) => s.nearStations.includes('forge'));
  const { forge, takeInHand } = useGameStore.getState();
  const [choosing, choose] = useState<Choice>('weapon');
  const [{ to: wanted, from: id }, setMind] = useState<Mind>(() => {
    const kind = weaponInHand();
    return beginWith(kind, inHand(pieces, kind));
  });
  const to = fitting(wanted), used = inHand(pieces, to.kind), rune = RUNES[to.kind];
  const own = pieces.filter(isWeaponPiece).filter(({ kind, at }) => kind === to.kind && at === SATCHEL)
    .sort((a, b) => Number(b.id === used?.id) - Number(a.id === used?.id));
  // (it may have been sold, or handed out, since)
  const from = own.find((one) => one.id === id) ?? null;
  const change = (what: Partial<Design>) => setMind({ to: { ...wanted, ...what }, from: from?.id });
  return {
    choosing, choose, to, from, own, here, has: inventory, rune: !!rune && (inventory[rune] ?? 0) > 0,
    offer: offerFor(from, to, { inventory, unlocks, xp }),
    pick: (kind) => setMind(beginWith(kind, inHand(pieces, kind))),
    begin: (one) => setMind(beginWith(to.kind, one)),
    change,
    set: (jewel) => change({ jewels: [...to.jewels.slice(0, Math.max(0, seatsIn(to) - 1)), jewel] }),
    takeOut: (place) => change({ jewels: to.jewels.filter((_, i) => i !== place) }),
    make: () => {
      const made = forge(to, from?.id);
      if (made) setMind({ to, from: made });
    },
    use: (one) => {
      takeInHand(one.id);
      readyWeapon(one.kind);
    },
  };
}
