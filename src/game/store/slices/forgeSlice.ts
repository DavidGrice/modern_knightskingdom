// The store's forge slice: weapons of the player's own choice, made new or out of one they have; one melted down; which of
// them they use; and jewels cut finer. What may be made, and what it takes, is all in crafting/forge.ts.
import { audio } from '@/lib/audio';
import { aName } from '@/lib/words';
import { itemOf, type Design } from '../../crafting/designs';
import { INTO_ONE, countsAs, finerThan, isForged, learnedBy, plus, sparedOf, whyNot, workOn } from '../../crafting/forge';
import { jewelItem, type Jewel } from '../../crafting/jewels';
import { SATCHEL, newId, type Piece } from '../../crafting/pieces';
import { nameOf } from '../../crafting/words';
import { ATTR_FX } from '../../data/effects';
import { ITEMS } from '../../data/items';
import { isWeapon, type WeaponSlot } from '../../data/weapons';
import { goodsNamed } from '../../plunder';
import { sharedActions } from './shared';
import type { SliceCreator } from './types';

/** one that can be worked on */
type Weapon = Piece & { kind: WeaponSlot };

export interface ForgeSlice {
  /** makes `to`, out of the weapon in the satchel that has the id `from`, or from nothing. Its id once it is made, or null */
  forge: (to: Design, from?: string) => string | null;
  /** half of its metal and all of its jewels back into the satchel, and no weapon any more */
  meltDown: (id: string) => boolean;
  /** the one of its kind that they use from now on */
  takeInHand: (id: string) => void;
  /** a finer jewel out of two alike */
  recut: (jewel: Jewel) => boolean;
}

export const createForgeSlice: SliceCreator<ForgeSlice> = (set, get) => {
  const { bumpQuestCounters } = sharedActions(set, get);
  const inSatchel = (id: string): Weapon | undefined => (
    get().pieces.find((piece): piece is Weapon => piece.id === id && piece.at === SATCHEL && isWeapon(piece.kind))
  );

  return {
    forge: ({ kind, plan, metal, grip, jewels }, id) => {
      const st = get(), to: Design = { kind, plan, metal, grip, jewels }, from = id === undefined ? null : inSatchel(id);
      if (from === undefined || whyNot(from, to, st)) return null;
      const made = from ? from.id : newId(st.pieces), work = workOn(from, to), hot = isForged(from, to), learned = learnedBy(from, to);
      // (as a double batch of anything else that is made)
      const spared = Math.random() < (st.attrSpent.craft ?? 0) * ATTR_FX.craft.doubleBatchChance ? sparedOf(work) : {};
      let inventory = plus(plus(plus(st.inventory, work.takes, -1), work.leaves), spared);
      if (from) inventory = plus(inventory, { [itemOf(from)]: -1 });
      set({
        inventory: plus(inventory, { [itemOf(to)]: 1 }),
        pieces: from ? st.pieces.map((piece) => (piece.id === made ? { ...piece, ...to, condition: hot ? 100 : piece.condition } : piece))
          : [...st.pieces, { ...to, id: made, condition: 100, at: SATCHEL }],
        ...(hot && { stats: { ...st.stats, itemsCrafted: st.stats.itemsCrafted + 1 } }),
        dirty: true,
      });
      if (learned) st.addXp('smithing', learned);
      audio.play(hot ? 'flame' : 'brick_connect', 0.7);
      const was = from && nameOf(from), is = nameOf(to);
      st.notify(`${!was ? `You made ${aName(is)}` : was === is ? `Your ${is} is ready` : `Your ${was} is ${aName(is)} now`}.`, true, 'hammer');
      if (Object.keys(spared).length) st.notify(`The work went well: ${goodsNamed(spared)} left over.`, false, 'hammer');
      for (const item of countsAs(from, to)) bumpQuestCounters('craft', item, 1);
      return made;
    },

    meltDown: (id) => {
      const st = get(), from = inSatchel(id);
      if (!from) return false;
      const { leaves } = workOn(from, null);
      set({
        inventory: plus(plus(st.inventory, leaves), { [itemOf(from)]: -1 }),
        pieces: st.pieces.filter((piece) => piece.id !== id),
        dirty: true,
      });
      audio.play('flame', 0.7);
      const left = goodsNamed(leaves);
      st.notify(`You melted down your ${nameOf(from)}. ${left ? `You get ${left} back.` : 'Nothing of it is left.'}`, false, 'flame');
      return true;
    },

    takeInHand: (id) => {
      const chosen = inSatchel(id);
      if (!chosen) return;
      set(({ pieces }) => ({
        pieces: pieces.map((piece) => {
          if (piece.id === id) return { ...piece, chosen: true };
          if (piece.kind !== chosen.kind || !piece.chosen) return piece;
          const { chosen: _, ...rest } = piece;
          return rest;
        }),
        dirty: true,
      }));
    },

    recut: ({ stone, cut }) => {
      const st = get(), finer = finerThan(cut), item = jewelItem({ stone, cut });
      if (!finer || (st.inventory[item] ?? 0) < INTO_ONE) return false;
      const made = jewelItem({ stone, cut: finer });
      set({ inventory: plus(st.inventory, { [item]: -INTO_ONE, [made]: 1 }), dirty: true });
      audio.play('brick_connect', 0.7);
      st.notify(`You cut ${aName(ITEMS[made].name)}.`, false, 'jewel');
      return true;
    },
  };
};
