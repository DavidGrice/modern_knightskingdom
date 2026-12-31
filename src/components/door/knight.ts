// Who stands before the emblem at the front door, and what they have on them.
import type { InHand } from '@/game/inHand';
import type { Metal } from '@/game/crafting/materials';
import { itemOf, plansOf, standard, type Design, type Kind, type Making } from '@/game/crafting/designs';
import { inHand, wholePieces } from '@/game/crafting/pieces';
import { bestMeleeTierOwned } from '@/game/data/melee';
import { originalLook } from '@/game/data/minifigs';
import type { MeleeWeaponId } from '@/game/data/weapons';
import type { FigureLook, SaveGame } from '@/game/types';
import type { Stance } from '@/lib/rig/stances';
import type { Fitted } from '@/components/character/gear/armor';

export interface Knight {
  look: FigureLook;
  weapon: InHand;
  /** their weapon as it was made; null for what is none, or for one as the forge always makes it */
  design: Design | null;
  shield: boolean;
  /** what its rim is of, if not as the original's */
  shieldMetal?: Metal;
  /** ...and their armor, as each was made */
  helmet: Fitted | null;
  plate: Fitted | null;
  /** they walk on the spot, instead of standing about */
  walks?: boolean;
  /** the upper half of them is what matters: on a small stage one sees it from nearer by */
  near?: boolean;
  /** how many times they have been asked to swing what is in their hand: once more, and they do */
  swings?: number;
}

/** whoever has no knight of their own is met by the Kingdom's first */
export const RICHARD: Knight = {
  look: originalLook('Richard the Strong', 'minifigrichardstrong00'),
  weapon: 'sword', design: standard('sword', 'base'), shield: true, helmet: null, plate: null,
};

/** what they show themselves with, the most knightly first */
const PROUDEST: readonly MeleeWeaponId[] = ['sword', 'halberd', 'spear'];

/** what one works with: its head beside theirs */
const TOOL: Stance = { rightarm: [0, -8, -12], righthand: [0, 0, 30] };

/** How they hold it for whoever looks at them, whatever else they do: up, and clear of their face. */
export const RAISED: Partial<Record<InHand, Stance>> = {
  sword: { rightarm: [14, 24, -14], righthand: [0, 0, 34] },
  halberd: { rightarm: [0, -10, -14], righthand: [0, 0, 45] },
  spear: { rightarm: [0, 20, -14], righthand: [0, 0, 35] },
  axe: { rightarm: [-8, -8, -18], righthand: [0, 0, 32] }, // (its blade over their hat, and one sees how broad it is)
  pickaxe: TOOL, hammer: TOOL, rod: TOOL,
};

/** The knight of a saved game, in the best armor they own, with a sword, or else a halberd or a spear: the one of its kind that
 *  they use. (Nobody has looked yet at what is in the save.) */
export function knightOf({ character, inventory, pieces }: Pick<SaveGame, 'character' | 'inventory' | 'pieces'>): Knight {
  const weapon = PROUDEST.find((kind) => bestMeleeTierOwned(kind, inventory)), whole = wholePieces(pieces);
  /** (what is lost of the pieces is as the forge always makes it: `settled` would do the same) */
  const worn = (kind: Kind): Making | null => {
    const finest = plansOf(kind).findLast((plan) => (inventory[itemOf({ kind, plan })] ?? 0) > 0);
    return finest ? inHand(whole, kind) ?? standard(kind, finest) : null;
  }, shield = worn('shield');
  return {
    look: character,
    weapon: weapon ?? 'fists',
    design: weapon ? inHand(whole, weapon) ?? standard(weapon, bestMeleeTierOwned(weapon, inventory)!) : null,
    shield: !!shield,
    shieldMetal: shield?.metal,
    helmet: worn('helmet'),
    plate: worn('chestplate'),
  };
}
