'use client';
// Wave 38 (A1) · the shared shape the three tier-scaling bosses (the green
// dragon, Cedric's own black dragon, Cedric's final stand) read from, so
// scaling lives in one place instead of three copies — see
// BlackDragonSiege.tsx's own now-retired local formula. Storm's Battle Dome
// deliberately has no BossId here: she's a 1-HP "first hit ends it" duel
// with no tier gate at all, and her own reputation-driven reaction-speed
// curve (game/enemyAi/: blows.ts's cooldown, movement.ts's speed) is already her real "gets harder" answer — force-
// fitting her would break the mechanic, not generalize it.
//
// Leaf module, same role as cedricSiege.ts/raiderRam.ts: reads difficulty.ts
// one-directionally; nothing the store imports touches this, so
// combat.ts -> bossEncounter.ts -> difficulty.ts -> gameStore.ts stays a
// one-way chain with no cycle.
import { DRAGON_TIER, BLACK_DRAGON_TIER, CEDRIC_SIEGE_TIER, difficultyState } from './difficulty';
import type { ItemId } from './types';

export type BossId = 'dragon' | 'blackDragon' | 'cedric';

interface BossEncounter {
  unlockTier: number;
  /** seconds in before a reinforcement/escalation phase, if still standing —
   *  undefined = a flat single-phase fight (both dragons today) */
  reinforceAt?: number;
}

export const BOSS_ENCOUNTERS: Record<BossId, BossEncounter> = {
  dragon: { unlockTier: DRAGON_TIER },
  blackDragon: { unlockTier: BLACK_DRAGON_TIER },
  cedric: { unlockTier: CEDRIC_SIEGE_TIER, reinforceAt: 20 }, // was CedricSiege.tsx's own FINAL_STAND_REINFORCE_AT
};

const BOSS_TIER_STEP = 0.15; // tunable: %/tier climbed past the fight's own unlock

/** Multiplier for that fight's own base hits-to-rout/HP. Relative to the
 *  FIGHT'S OWN unlock tier, not tier 0, so a player who just cleared the
 *  gate meets it exactly as tuned; only climbing further makes it harder.
 *  (Black dragon's own numbers won't move under today's TIER_RULES, since
 *  BLACK_DRAGON_TIER already sits at the curve's ceiling — same as before,
 *  just no longer a duplicated formula.)
 *
 *  Wave 39 (A4): `difficultyState.difficultyMult` (Normal/Hard/Grueling,
 *  see difficulty.ts's DIFFICULTIES) layers on top of the tier-climb scale
 *  above, the same composition raidStrength() uses — a Grueling player
 *  fighting Cedric's rematch right at his own unlock tier still feels the
 *  manual multiplier, not just further tier climbing. */
export function bossTierScale(id: BossId): number {
  return (1 + Math.max(0, difficultyState.tier - BOSS_ENCOUNTERS[id].unlockTier) * BOSS_TIER_STEP)
    * difficultyState.difficultyMult;
}

interface BossReward { items: Partial<Record<ItemId, number>>; xp: number }

/** A real reward for winning outright — separate from each siege's own
 *  "weathered it" consolation (left inline, unchanged, per fight). */
export const BOSS_VICTORY_REWARD: Record<BossId, BossReward> = {
  dragon: { items: { gold: 25, iron_bar: 1, plank: 3, star_bar: 1 }, xp: 30 },
  blackDragon: { items: { gold: 50, iron_bar: 3, plank: 4, black_bar: 2, star_bar: 2 }, xp: 60 },
  cedric: { items: { gold: 70, iron_bar: 4, plank: 6, stone: 6, black_bar: 4 }, xp: 90 }, // (each time after the first)
};

/**
 * Wave 50 (C2) · a small, separate drop-CHANCE table for combat.ts's new
 * 'legendary' MeleeTier (see combat.ts's own MELEE_TIERS header for the
 * fixed-tier vs. per-instance-roll fork this resolved). Deliberately NOT
 * folded into BOSS_VICTORY_REWARD above: that table is a flat, ALWAYS-
 * granted payout, while this one is a rare, independent roll layered on top
 * of it at each fight's own real Satchel-bound victory moment (both dragon
 * routs, Cedric's one-shot capstone — see combat.ts's markCedricDefeated
 * call sites and DragonSiegeController.tsx's own `end()`). Odds
 * climb with each fight's own unlock tier, the same relative-difficulty
 * ordering `bossTierScale` itself already reasons about: the green dragon
 * (lowest unlockTier, the most repeatable of the three) is the stingiest,
 * Cedric's own unfarmable one-shot capstone the most generous.
 */
const BOSS_LEGENDARY_DROP: Record<BossId, { item: ItemId; chance: number }> = {
  dragon: { item: 'sword_legendary', chance: 0.08 },
  blackDragon: { item: 'sword_legendary', chance: 0.15 },
  cedric: { item: 'halberd_legendary', chance: 0.25 },
};

/** Roll one boss's own legendary-drop chance — null on a miss (the common
 *  case). Callers add the result to the player's own inventory via
 *  `addItems`/`grant` themselves, alongside their own existing reward/notify
 *  logic, rather than this function reaching into the store. */
export function rollBossLegendaryDrop(id: BossId): ItemId | null {
  const d = BOSS_LEGENDARY_DROP[id];
  return Math.random() < d.chance ? d.item : null;
}
