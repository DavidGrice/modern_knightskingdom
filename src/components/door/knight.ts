// Who stands before the emblem at the front door, and what they have on them.
import type { InHand } from '@/game/inHand';
import { bestChestplateOwned } from '@/game/data/armor';
import { bestMeleeTierOwned, type MeleeTier } from '@/game/data/melee';
import { originalLook } from '@/game/data/minifigs';
import type { MeleeWeaponId } from '@/game/data/weapons';
import type { ChestplateTier, FigureLook, SaveGame } from '@/game/types';
import type { Stance } from '@/lib/rig/stances';

export interface Knight {
  look: FigureLook;
  weapon: InHand;
  tier: MeleeTier;
  shield: boolean;
  helmet: boolean;
  plate: ChestplateTier | null;
}

/** whoever has no knight of their own is met by the Kingdom's first */
export const RICHARD: Knight = {
  look: originalLook('Richard the Strong', 'minifigrichardstrong00'),
  weapon: 'sword', tier: 'base', shield: true, helmet: false, plate: null,
};

/** what they show themselves with, the most knightly first */
const PROUDEST: readonly MeleeWeaponId[] = ['sword', 'halberd', 'spear'];

/** How they hold it for whoever looks at them, whatever else they do: up, and clear of their face. */
export const RAISED: Partial<Record<InHand, Stance>> = {
  sword: { rightarm: [14, 24, -14], righthand: [0, 0, 34] },
  halberd: { rightarm: [0, -10, -14], righthand: [0, 0, 45] },
  spear: { rightarm: [0, 20, -14], righthand: [0, 0, 35] },
};

/** The knight of a saved game, in the best of what they own. */
export function knightOf({ character, inventory }: Pick<SaveGame, 'character' | 'inventory'>): Knight {
  const weapon = PROUDEST.find((kind) => bestMeleeTierOwned(kind, inventory));
  return {
    look: character,
    weapon: weapon ?? 'fists',
    tier: (weapon && bestMeleeTierOwned(weapon, inventory)) ?? 'base',
    shield: (inventory.shield ?? 0) > 0,
    helmet: (inventory.helmet ?? 0) > 0,
    plate: bestChestplateOwned(inventory)?.id ?? null,
  };
}
