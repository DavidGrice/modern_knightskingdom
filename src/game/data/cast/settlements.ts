// The people who live out in the other worlds and belong to no court. Three sell the deed to a settlement at their own
// place, once two of their errands are done (data/settlements.ts holds the errands and the deed); Wyeth has errands only.
import { placeAt } from '../worlds';
import { SETTLEMENT_QUESTS } from '../settlements';
import type { NpcDef } from './types';

export const SETTLEMENT_NPCS: NpcDef[] = [
  {
    id: 'fenwick',
    name: 'Fenwick',
    title: 'Ruins Scavenger',
    config: {
      name: 'Fenwick', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
      armColor: 73, handColor: 18, legColor: 38, hipColor: 73,
    },
    ...placeAt('template-08', 'fenwick'),
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      'I have searched these old foundations for years. Nobody else wants them.',
      'You look like somebody who could make something of this place.',
      'Bring me enough stone to repair the walls, and clear out what lives in the cellars. After that you can buy this land.',
    ],
    sideQuests: SETTLEMENT_QUESTS.fenwick,
  },
  {
    id: 'torvald',
    name: 'Torvald',
    title: 'Frozen Pass Prospector',
    config: {
      name: 'Torvald', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
      armColor: 70, handColor: 18, legColor: 70, hipColor: 22,
    },
    ...placeAt('template-07', 'torvald'),
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      'The wind is hard up here, but look around: trees on one side, and rock full of ore on the other.',
      'The people of the Lodge work in the woods here, but nobody has made a home in this pass yet.',
      'Help me build a shelter from the wind, and make the trail safe. Then I will sell you this land.',
    ],
    sideQuests: SETTLEMENT_QUESTS.torvald,
  },
  // one who stayed when the war moved on, and no builder: his talk is of the old engine and the iron in it
  {
    id: 'garrick',
    name: 'Garrick',
    title: 'Siege Camp Smith',
    config: {
      name: 'Garrick', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
      armColor: 44, handColor: 18, legColor: 46, hipColor: 47,
    },
    ...placeAt('template-04', 'garrick'),
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      'That old war machine has been aimed at the same keep since before I was born, and it never fired. There is still good iron in it.',
      "The Builders' Guild has work for its members, up at the hall. I have some for you too, if you like to finish what others gave up.",
      'Repair what is left of this camp and drive out what has moved in. Then I will sell you the land. It is a fine place for a keep of your own.',
    ],
    sideQuests: SETTLEMENT_QUESTS.garrick,
  },
  // he minds the crossing: for fishing he sends one on to the Anglers' hall, whose errands are its own
  {
    id: 'wyeth',
    name: 'Wyeth',
    title: 'River Landing Ferryman',
    config: {
      name: 'Wyeth', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
      armColor: 23, handColor: 18, legColor: 23, hipColor: 22,
    },
    ...placeAt('template-03', 'wyeth'),
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      'This landing used to be full of boats. Now I see mostly carts and quiet water.',
      "Do you like to fish? Then ask at the hall of the Anglers' Circle. I look after the dock.",
      'With enough wood and stone I can keep this old landing in good repair.',
    ],
    repTitles: [
      { min: 0, title: 'River Landing Ferryman' },
      { min: 30, title: 'Trusted of the Landing' },
      { min: 80, title: "Wyeth's Right Hand" },
      { min: 160, title: 'Warden of the Crossing' },
    ],
    sideQuests: [
      {
        id: 'wy_dockrepair', kind: 'craft', target: 'plank', need: 6,
        label: 'Make 6 planks to repair the loading dock',
        xpSkill: 'woodcutting', xp: 40, rewardItems: { stone: 3, gold: 14 },
      },
      {
        id: 'wy_towpath', kind: 'gather', target: 'stone', need: 8,
        label: 'Mine 8 stone to mend the path by the river',
        xpSkill: 'mining', xp: 45, rewardItems: { plank: 3, gold: 16 },
      },
      {
        id: 'wy_cartgoods', kind: 'gather', target: 'wood', need: 10,
        label: 'Chop 10 logs for the carts at the landing',
        xpSkill: 'woodcutting', xp: 40, rewardItems: { gold: 18 },
      },
    ],
  },
];
