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
      armColor: 90, handColor: 18, legColor: 38, hipColor: 90,
    },
    ...placeAt('template-08', 'fenwick'),
    keepProps: false,
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      "Been picking through these old foundations for years now. Nobody else wants them.",
      "You look like you could actually DO something with this place.",
      "Bring me stone enough to shore the walls, and clear out whatever's nesting in the cellars — the deed's yours after that.",
    ],
    sideQuests: SETTLEMENT_QUESTS.fenwick,
  },
  {
    id: 'torvald',
    name: 'Torvald',
    title: 'Frozen Pass Prospector',
    config: {
      name: 'Torvald', headDonor: 'minifiggenericgood00', bodyDonor: 'minifiggenericgood00',
      armColor: 70, handColor: 18, legColor: 70, hipColor: 24,
    },
    ...placeAt('template-07', 'torvald'),
    keepProps: false,
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      "Wind cuts hard through this pass, but look at what it's cut INTO — timber on one side, good ore-bearing rock on the other.",
      "The Lodge folk work the trees, and rightly, but nobody's put down real roots here yet.",
      'Shore up a shelter against this wind and clear the trail of what prowls it, and I\'ll see about a proper deed.',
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
    keepProps: false,
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      "That old war machine's stood aimed at the same keep since before I was born — still cocked, never loosed. There's good iron left in her bones, if a man's not afraid to pry.",
      "The Guild keeps a board of real work up at the hall there — mind you take a look. But I've a different kind of work in mind, if you're the sort who finishes what others walked away from.",
      "Shore up what's left of this camp and clear it of what's moved in since, and I'll see the deed's yours. A siege camp makes a fine start for a keep of your own.",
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
      armColor: 23, handColor: 18, legColor: 23, hipColor: 25,
    },
    ...placeAt('template-03', 'wyeth'),
    keepProps: false,
    greetSound: 'villager',
    portrait: '/assets/minifigs/minifiggenericgood00.png',
    lines: [
      "Boats and barges used to line this landing three deep. These days it's mostly cart tracks and quiet water — for now.",
      "The Circle keeps their board up past the hall, if fishing's more your trade. Me, I mind the dock and what crosses it.",
      "Bring me wood and stone enough and I'll see the old landing holds together a while longer.",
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
        label: 'Mill 6 planks to shore up the loading dock',
        xpSkill: 'woodcutting', xp: 40, rewardItems: { stone: 3, gold: 14 },
      },
      {
        id: 'wy_towpath', kind: 'gather', target: 'stone', need: 8,
        label: 'Haul 8 stone to firm up the towpath',
        xpSkill: 'mining', xp: 45, rewardItems: { plank: 3, gold: 16 },
      },
      {
        id: 'wy_cartgoods', kind: 'gather', target: 'wood', need: 10,
        label: 'Bring 10 logs down to the landing for the carts',
        xpSkill: 'woodcutting', xp: 40, rewardItems: { gold: 18 },
      },
    ],
  },
];
