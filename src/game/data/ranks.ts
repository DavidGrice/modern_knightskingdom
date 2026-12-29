import type { SkillId } from '../types';

interface SkillDef {
  id: SkillId;
  name: string;
  icon: string;
  unlockFlag?: string; // feature flag that gates the skill
}

export const SKILLS: SkillDef[] = [
  { id: 'woodcutting', name: 'Woodcutting', icon: '🪓' },
  { id: 'building', name: 'Building', icon: '🔨' },
  { id: 'combat', name: 'Combat', icon: '⚔️' },
  { id: 'farming', name: 'Farming', icon: '🌾' },
  { id: 'mining', name: 'Mining', icon: '⛏️', unlockFlag: 'mining' },
  { id: 'smithing', name: 'Smithing', icon: '🔥', unlockFlag: 'smithing' },
  { id: 'fishing', name: 'Fishing', icon: '🎣', unlockFlag: 'fishing' },
];

/** xp needed to reach a given level (quadratic curve). */
export function xpForLevel(level: number): number {
  return 50 * level * level;
}

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 50));
}

/** the skill nearest its next level, how far along to it (0 to 1), and the XP still wanting: whichever level the hero
 *  gains next, this is it, near enough */
export function nextLevelUp(xp: Record<SkillId, number>): { skill: SkillDef; level: number; along: number; left: number } {
  const all = SKILLS.map((skill) => {
    const level = levelFromXp(xp[skill.id]);
    const from = xpForLevel(level), to = xpForLevel(level + 1);
    return { skill, level: level + 1, along: (xp[skill.id] - from) / (to - from), left: Math.ceil(to - xp[skill.id]) };
  });
  return all.reduce((best, s) => (s.along > best.along ? s : best));
}

export interface RankDef {
  name: string;
  /** the levels of all skills together that it takes */
  minTotalLevel: number;
  title: string;
  /** the quest it takes as well */
  quest?: string;
  /** so many times Cedric must have been taken */
  captures?: number;
}

/** The way up, lowest first. Each asks for a longer climb than the one before; the last three ask for a deed too. Every rank
 *  past the first brings a perk, and the highest opens New Game+. */
export const RANKS: RankDef[] = [
  { name: 'Peasant', minTotalLevel: 0, title: 'a humble villager' },
  { name: 'Laborer', minTotalLevel: 3, title: 'a hard worker of the realm' },
  { name: 'Squire', minTotalLevel: 8, title: 'a knight in training' },
  { name: 'Knight', minTotalLevel: 16, title: 'defender of the kingdom', quest: 'knights_arms' },
  { name: 'Paladin', minTotalLevel: 28, title: 'champion of the realm', quest: 'paladins_keep' },
  { name: 'Marshal', minTotalLevel: 45, title: "the King's most trusted helper", captures: 1 },
];

export function rankFromTotalLevel(total: number, completedQuests: string[], cedricCaptures = 0): RankDef {
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (total < r.minTotalLevel || (r.quest && !completedQuests.includes(r.quest)) || cedricCaptures < (r.captures ?? 0)) break;
    rank = r;
  }
  return rank;
}

/** The rank after this one, what it still asks for (levels, a quest, Cedric taken), and how much of what it asks for is done
 *  (0 to 1; the deed counts as much as one level); null at the top. */
export function nextRank(total: number, completedQuests: string[], cedricCaptures = 0) {
  const at = RANKS.indexOf(rankFromTotalLevel(total, completedQuests, cedricCaptures));
  const rank = RANKS[at + 1];
  if (!rank) return null;
  const climb = rank.minTotalLevel - RANKS[at].minTotalLevel;
  const levels = Math.max(0, rank.minTotalLevel - total);
  const quest = rank.quest && !completedQuests.includes(rank.quest) ? rank.quest : undefined;
  const capture = cedricCaptures < (rank.captures ?? 0);
  const deed = rank.quest || rank.captures ? 1 : 0, wanting = quest || capture ? 1 : 0;
  return { rank, levels, quest, capture, along: (climb - levels + deed - wanting) / (climb + deed) };
}

export function totalSkillLevel(xp: Record<SkillId, number>): number {
  return SKILLS.reduce((t, s) => t + levelFromXp(xp[s.id]), 0);
}

/** One perk for every rank past the first. */
export function perkSlotsEarned(xp: Record<SkillId, number>, completedQuests: string[], cedricCaptures = 0): number {
  return RANKS.indexOf(rankFromTotalLevel(totalSkillLevel(xp), completedQuests, cedricCaptures));
}
