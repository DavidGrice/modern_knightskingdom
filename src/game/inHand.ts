// What the player has in hand, for those who draw it: their own two hands in first person (fps/Viewmodel.tsx) and their
// figure in third person (fps/PlayerAvatar.tsx).
import type { FightWeapon } from './combat/fightClips';
import { activeMelee, activeRanged } from './combat';
import { crewState } from './crew';
import type { Design } from './crafting/designs';
import type { Metal } from './crafting/materials';
import { inHand } from './crafting/pieces';
import { ownsMeleeSlot, type MeleeTier } from './data/melee';
import { useGameStore } from './store/gameStore';
import { joustNow } from './tilt/now';
import type { ItemId } from './types';

/** a weapon, a tool to work with, or the lance of a joust */
export type InHand = FightWeapon | 'lance' | 'pickaxe' | 'hammer' | 'rod';

/** the tool for each kind of work, and the item it is */
const TOOL_FOR: Readonly<Record<string, { tool: PlayerHolds['has']; item: ItemId }>> = {
  rock: { tool: 'pickaxe', item: 'pickaxe' },
  dig: { tool: 'pickaxe', item: 'pickaxe' },
  fishing: { tool: 'rod', item: 'fishing_rod' },
  tree: { tool: 'axe', item: 'axe' },
  construct: { tool: 'hammer', item: 'hammer' },
};

export interface PlayerHolds {
  /** (a great sword of theirs is a sword of the better tiers) */
  has: Exclude<InHand, 'spell' | 'greatsword'>;
  /** how good a sword or halberd it is */
  tier: MeleeTier;
  /** the weapon as it was made; null for anything else */
  design: Design | null;
  /** whether there is a bolt for the crossbow, an arrow for the longbow */
  loaded: boolean;
  /** whether a shield is on the left arm, and what it is made of (nothing said of one that is lent) */
  shield: boolean;
  shieldMetal?: Metal;
}

/** both hands on the engine that is crewed */
const EMPTY_HANDED: PlayerHolds = { has: 'fists', tier: 'base', design: null, loaded: false, shield: false };

/** The lance in a joust, and a shield with it, both lent; else the bow or crossbow readied; else the tool for the work before
 *  them; else the weapon readied; else nothing, as at a siege engine. Nothing else that they do not own. */
export function playerHolds(): PlayerHolds {
  if (crewState.engineId) return EMPTY_HANDED;
  const st = useGameStore.getState();
  const owns = (item: ItemId) => (st.inventory[item] ?? 0) > 0;
  const melee = activeMelee();
  const work = TOOL_FOR[st.targetKind ?? ''];
  const lance = !!joustNow(), working = work && owns(work.item);
  const weapon = lance ? null : activeRanged() ?? (!working && ownsMeleeSlot(melee, st.inventory) ? melee : null);
  const has: PlayerHolds['has'] = lance ? 'lance' : weapon ?? (working ? work.tool : 'fists');
  const design = weapon && inHand(st.pieces, weapon), shield = has === 'longbow' || lance ? null : inHand(st.pieces, 'shield');
  return {
    has,
    tier: design?.plan ?? 'base',
    design,
    loaded: owns(has === 'longbow' ? 'arrow' : 'bolt'),
    shield: lance || !!shield,
    shieldMetal: shield?.metal,
  };
}
