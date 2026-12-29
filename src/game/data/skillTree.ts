// The talents: each of the seven skills has a branch of four. They are not bought. A talent wakes when the field of its skill's
// color on the shield one wears is strong enough (game/mosaic/read.ts) and the skill has come far enough (TALENT_LEVELS in
// game/mosaic/plates.ts); `skillTree` in the store says which are awake. What each does, as numbers, is in effects.ts.
import type { SkillId } from '../types';

export interface TalentDef {
  id: string;
  skill: SkillId;
  tier: 1 | 2 | 3 | 4;
  name: string;
  desc: string;
}

function branch(
  skill: SkillId,
  names: [string, string, string, string],
  descs: [string, string, string, string],
): TalentDef[] {
  return ([1, 2, 3, 4] as const).map((tier) => ({ id: `${skill}${tier}`, skill, tier, name: names[tier - 1], desc: descs[tier - 1] }));
}

// (The fourth of each is a sharper version of its third, at the same place in the code.)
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
