'use client';
// What somebody at the forge has in mind: the weapon or the piece of armor they are deciding on, and what it is to be made of, one they have or
// nothing. What it takes and why it cannot be made is said by game/crafting/forge.ts, and it is made in the store.
import { useState } from 'react';
import { readyWeapon, weaponInHand } from '@/game/combat';
import { isArms, seatsIn, standard, type Kind, type Making } from '@/game/crafting/designs';
import { offerFor, type Offer, type Stock } from '@/game/crafting/forge';
import type { Jewel } from '@/game/crafting/jewels';
import { SATCHEL, designOf, inHand, type Piece } from '@/game/crafting/pieces';
import { RUNES } from '@/game/data/melee';
import { useGameStore } from '@/game/store/gameStore';

/** what one decides on, one after the other */
export type Choice = 'weapon' | 'drawing' | 'metal' | 'grip' | 'jewels' | 'element';
/** `from`: the id of the weapon it is made of. `to` may have more jewels than there is room for just now: whoever only looks at
 *  another metal has them all again when they go back. */
interface Mind { to: Making; from?: string }

export interface Forging {
  /** which of them they are at */
  choosing: Choice;
  choose: (what: Choice) => void;
  /** the one they are deciding on */
  to: Making;
  /** the one of theirs that it is made of; null: it is a new one */
  from: Piece | null;
  /** all of that kind that they have, the one in use first */
  own: Piece[];
  offer: Offer;
  /** what is in their satchel */
  has: Stock;
  /** whether what they have of this kind is enchanted */
  rune: boolean;
  /** whether they stand at a forge */
  here: boolean;
  /** begins with the one of this kind that they use, or with a new one if they have none */
  pick: (kind: Kind) => void;
  /** begins anew, with one of theirs or (null) with nothing */
  begin: (from: Piece | null) => void;
  /** (a drawing or a metal with room for fewer jewels: the last ones are left out) */
  change: (what: Partial<Pick<Making, 'plan' | 'metal' | 'grip' | 'element'>>) => void;
  /** (where there is no more room, in place of the last) */
  set: (jewel: Jewel) => void;
  takeOut: (place: number) => void;
  make: () => void;
  /** the one of its kind that they use from now on, and have in hand or on */
  use: (one: Piece) => void;
}

const beginWith = (kind: Kind, one: Piece | null): Mind => (one ? { to: designOf(one), from: one.id } : { to: standard(kind, 'base') });
const fitting = (to: Making): Making => ({ ...to, jewels: to.jewels.slice(0, seatsIn(to)) });

export function useForging(): Forging {
  const pieces = useGameStore((s) => s.pieces), inventory = useGameStore((s) => s.inventory), unlocks = useGameStore((s) => s.unlocks);
  const xp = useGameStore((s) => s.xp), here = useGameStore((s) => s.nearStations.includes('forge'));
  const { forge, takeInHand } = useGameStore.getState();
  const [choosing, choose] = useState<Choice>('weapon');
  const [{ to: wanted, from: id }, setMind] = useState<Mind>(() => {
    const kind = weaponInHand();
    return beginWith(kind, inHand(pieces, kind));
  });
  const to = fitting(wanted), used = inHand(pieces, to.kind), rune = isArms(to) ? RUNES[to.kind] : undefined;
  const own = pieces.filter(({ kind, at }) => kind === to.kind && at === SATCHEL)
    .sort((a, b) => Number(b.id === used?.id) - Number(a.id === used?.id));
  // (it may have been sold, or handed out, since)
  const from = own.find((one) => one.id === id) ?? null;
  const change = (what: Partial<Making>) => setMind({ to: { ...wanted, ...what }, from: from?.id });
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
      if (isArms(one)) readyWeapon(one.kind); // (armor is on as soon as it is chosen)
    },
  };
}
