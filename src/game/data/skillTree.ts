import type { SkillId } from '../types';
import { totalSkillLevel, levelFromXp } from './ranks';
import { RESPEC_BASE_GOLD, RESPEC_GOLD_PER_POINT } from './playerAttributes';
import { capital, counted } from '@/lib/words';

// The Talent Tree (Phase 21): each of the seven skills carries a three-tier
// branch of permanent talents. Points are earned by playing — one per total
// skill level, the same derived-not-stored pattern as perk slots — and each
// tier gates on both the previous talent and a real level in that skill, so
// a branch deepens with the craft it belongs to. Node icons are the original
// game's own assets (chroma-keyed piece thumbnails, the castle-stone sprite,
// portraits), per the "original assets first" directive.
interface TalentDef {
  id: string;
  skill: SkillId;
  tier: 1 | 2 | 3 | 4;
  name: string;
  desc: string;
  cost: number;      // talent points (tier number)
  reqLevel: number;  // minimum level in this talent's own skill
  icon: string;      // image path from the extraction's assets
}

const ICONS: Record<SkillId, string> = {
  woodcutting: '/assets/props/scenery/l243500.png',    // the pine tree mold
  mining: '/assets/textures/ui/spr187_256x256.png',    // the castle-stone sprite
  smithing: '/assets/props/windows_doors/06_l318500.png', // portcullis ironwork
  fishing: '/assets/textures/water/spr199_256x256.png',   // the water ripple
  building: '/assets/props/scenery/l301500.png',       // the workbench crate
  combat: '/assets/minifigs/minifigrichardstrong00.png',  // the Master-at-Arms
  farming: '/assets/props/scenery/l374100.png',        // the wildflowers mold
};

function branch(
  skill: SkillId,
  names: [string, string, string, string],
  descs: [string, string, string, string],
): TalentDef[] {
  return ([1, 2, 3, 4] as const).map((tier) => ({
    id: `${skill}${tier}`,
    skill,
    tier,
    name: names[tier - 1],
    desc: descs[tier - 1],
    cost: tier,
    reqLevel: tier === 1 ? 2 : tier === 2 ? 5 : tier === 3 ? 8 : 11,
    icon: ICONS[skill],
  }));
}

// Wave 52 (D3): a 4th "mastery" tier per skill, continuing the existing
// 2/5/8 level-gate sequence's own +1-per-step second-order pattern (11).
// Each mastery is a single-constant sharpening of that same skill's own
// tier-3 capstone mechanism (never a new hook point) — see the exact call
// sites in the store's slices and combat.ts (each skillTree.includes('<skill>4') check).
export const TALENTS: TalentDef[] = [
  ...branch('woodcutting',
    ['Timber Sense', 'Deep Rings', 'Forest Bounty', 'Ancient Growth'],
    ['+10% Woodcutting XP.', '15% chance of an extra log per chop.', 'Trees give you flowers twice as often.', 'Trees always give you a flower.']),
  ...branch('mining',
    ['Stone Sense', 'Ore Eye', 'Vein Splitter', 'Deep Vein Mastery'],
    ['+10% Mining XP.', '+15% chance of ore from an ordinary boulder.', 'Iron veins give bonus stone twice as often.', 'Iron veins always give bonus stone.']),
  ...branch('smithing',
    ['Forge Sense', 'Tempered Edges', 'Guild Rates', 'Master Forge'],
    ['+10% Smithing XP.', 'Tools and weapons wear 20% slower.', 'Workbench repairs cost half the materials.', 'Workbench repairs cost only a twentieth of the materials.']),
  ...branch('fishing',
    ['Water Sense', 'Steady Line', 'Full Net', 'River Sovereign'],
    ['+10% Fishing XP.', 'You have 0.3 seconds longer to pull in a fish when it bites.', '15% chance to land two fish at once.', '30% chance to land two fish at once.']),
  ...branch('building',
    ['Brick Sense', 'Sure Hammer', 'Raised Right', 'Grand Architect'],
    ['+10% Building XP.', 'Every swing of your hammer on a building site counts 15% extra.', 'Every swing counts another 15% extra.', 'Every swing counts another 20% extra.']),
  ...branch('combat',
    ['Battle Sense', 'Second Wind', 'Heavy Hand', 'Master-at-Arms'],
    ['+10% Combat XP.', '+10 maximum stamina.', '+1 melee damage.', '+1 more melee damage.']),
  ...branch('farming',
    ['Field Sense', 'Rich Soil', 'Heavy Sheaves', 'Bountiful Harvest'],
    ['+10% Farming XP.', 'Crops grow 12% faster.', 'You get 1 more wheat from every harvest.', 'You get 2 more wheat from every harvest, not 1.']),
];

export const TALENT_BY_ID = Object.fromEntries(TALENTS.map((t) => [t.id, t])) as Record<string, TalentDef>;

export function talentPointsEarned(xp: Record<SkillId, number>): number {
  return totalSkillLevel(xp);
}

export function talentPointsSpent(tree: string[]): number {
  return tree.reduce((sum, id) => sum + (TALENT_BY_ID[id]?.cost ?? 0), 0);
}

/** whether a talent can be bought right now (owned prerequisites, skill
 *  level, and unspent points are all checked) */
export function talentBuyable(
  t: TalentDef,
  tree: string[],
  xp: Record<SkillId, number>,
): { ok: boolean; why: string } {
  if (tree.includes(t.id)) return { ok: false, why: 'Already learned.' };
  if (t.tier > 1 && !tree.includes(`${t.skill}${t.tier - 1}`)) {
    return { ok: false, why: `Learn ${TALENT_BY_ID[`${t.skill}${t.tier - 1}`].name} first.` };
  }
  if (levelFromXp(xp[t.skill] ?? 0) < t.reqLevel) {
    return { ok: false, why: `You need level\u00a0${t.reqLevel} in ${capital(t.skill)} first.` };
  }
  const unspent = talentPointsEarned(xp) - talentPointsSpent(tree);
  if (unspent < t.cost) return { ok: false, why: `You need ${counted(t.cost, 'talent point')} for ${t.name}, and you have ${unspent}.` };
  return { ok: true, why: '' };
}

// --- respec (Wave 32) -------------------------------------------------------
// Attributes got a full-reset respec in Wave 9 (see playerAttributes.ts); the
// talent tree never got its mirror. Reusing RESPEC_BASE_GOLD/RESPEC_GOLD_PER_POINT
// verbatim rather than inventing talent-specific constants keeps exactly one
// respec-pricing model in the game — talent costs (1-3 per node) are the same
// rough magnitude as attribute points, so a second scale would be a distinction
// without a difference. Full reset only, and more apt here than for attributes:
// talents are tier/prerequisite-chained, so a partial refund would have to
// validate which nodes can be dropped without orphaning a child tier — a full
// wipe sidesteps that entirely.
export function talentRespecCost(pointsSpent: number): number {
  if (pointsSpent <= 0) return 0;
  return RESPEC_BASE_GOLD + RESPEC_GOLD_PER_POINT * pointsSpent;
}
