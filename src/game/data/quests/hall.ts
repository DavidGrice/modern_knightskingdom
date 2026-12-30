// The errands of the great hall. Whoever gives one asks to see something on the shield, on the floor or in the pictures
// (mosaic/asks.ts), and gives for it what no level gives: a plate of its own (`won`), or the plan of a thing sooner than the
// levels bring it (mosaic/makings.ts, where each such thing names its errand). They are people one can always go back to: Alric
// and Beda offer no more errands once they live at the homestead.
import type { SideQuestDef } from '../cast/types';

/** merged into each giver's own errands by `sideQuestsOf`, after those that come before them */
export const HALL_QUESTS: Readonly<Record<string, SideQuestDef[]>> = {
  wyeth: [{
    id: 'wy_wager', kind: 'hall', target: 'fishingField', need: 22, requires: ['wy_dockrepair'],
    says: 'The anglers lend their hook only to one of their own. Come back with a shield that shows it.',
    label: 'Wear a shield whose field of fishing counts 22 or more',
    xpSkill: 'fishing', xp: 60, rewardItems: { gold: 12 }, gives: { plate: 'hook', plan: 'salmon' },
  }],
  john: [{
    id: 'j_gate', kind: 'hall', target: 'keepGate', need: 24, requires: ['j_planks'],
    says: "The King's mason wants to see your work before he lets you see his drawings.",
    label: 'Lay the 24 stones of the gate in your picture of the Keep on the Hill',
    xpSkill: 'building', xp: 60, rewardItems: { wood: 6, iron_ore: 8 }, gives: { plan: 'builder' },
  }],
  garrick: [{
    id: 'ga_masters', kind: 'hall', target: 'clasps', need: 1, requires: ['camp_shore'],
    says: 'Two masters built that old war machine side by side, and it still stands. Show me two crafts of yours that get along as well.',
    label: 'Close a clasp on the floor of your great hall',
    xpSkill: 'smithing', xp: 60, rewardItems: { stone: 10 }, gives: { plan: 'wheel' },
  }],
  storm: [{
    id: 's_dare', kind: 'hall', target: 'patterns', need: 3, requires: ['s_firstblood'], allegiance: 2,
    says: 'A shield without order makes me laugh. Bring one with three patterns on it, and you shall wear my ribbon.',
    label: 'Wear a shield with 3 patterns on it',
    xpSkill: 'combat', xp: 90, rewardItems: { gold: 20 }, gives: { plate: 'ribbon' },
  }],
};

/** who gives an errand of the great hall */
export const giverOfHall = (questId: string): string => Object.keys(HALL_QUESTS).find((npc) => HALL_QUESTS[npc].some(({ id }) => id === questId))!;
