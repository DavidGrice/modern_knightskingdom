import type { Quest } from '../types';
import { LAND_TIERS } from './landTiers';

// Linear quest chain: each quest becomes active when the previous one completes.
export const QUESTS: Quest[] = [
  {
    id: 'first_steps',
    name: 'First Steps',
    description: 'Every knight starts small. Go into the woods and chop some trees.',
    objectives: [{ id: 'chop', label: 'Chop 5 wood logs', kind: 'gather', target: 'wood', count: 5 }],
    rewardText: 'Woodcutting XP and some gold',
    xp: { woodcutting: 40 },
    grantItems: { gold: 8 },
  },
  {
    id: 'cozy_beginnings',
    name: 'Cozy Beginnings',
    description: 'Make planks from your logs, then build a campfire and a workbench at your homestead. Press {build} to build.',
    objectives: [
      { id: 'planks', label: 'Craft 4 planks', kind: 'craft', target: 'plank', count: 4 },
      { id: 'fire', label: 'Build a Campfire', kind: 'build', target: 'campfire', count: 1 },
      { id: 'bench', label: 'Build a Workbench', kind: 'build', target: 'workbench', count: 1 },
    ],
    rewardText: 'Unlocks Fishing and sturdier walls',
    xp: { building: 60 },
    unlocks: ['fishing', 'building2'],
    grantItems: { gold: 14 },
  },
  {
    // Phase 20 travel beat: the reveal toast said John "will receive you at
    // The River Landing" — this made actually going there the quest. That
    // toast is generated live from the NPC's own `world` field (see
    // gameStore.ts's revealAfterQuest handler), so it already follows him
    // automatically; this quest's own hardcoded destination/text did not,
    // and needed updating alongside his NpcDef.
    // 2026-08-25: John moved to The King's Approach (template-01) — see
    // npcs.ts's own comment on his NpcDef for why (his real Grok cast data
    // places him with the royal court, not the river dock). Updated this
    // quest's travel target and text to follow him there; the quest's own
    // id (`word_from_river`) is kept as-is for save compatibility even
    // though the name reads a little stale now — the same "an old id can
    // outlive what it originally described" convention this project
    // already uses for buildable ids (buildables.ts's `labAssetId`).
    id: 'word_from_river',
    name: 'Word from the Castle',
    description: "John of Mayne looks after the stores of the realm at the King's Approach. Look at the travel map at the signpost: it shows you the way. Go there by the road and talk to him.",
    objectives: [
      { id: 'go', label: "Travel to the King's Approach", kind: 'visit', target: 'template-01', count: 1 },
      { id: 'meet', label: 'Talk to John of Mayne', kind: 'talk', target: 'john', count: 1 },
    ],
    rewardText: 'Gold and the thanks of the Quartermaster',
    xp: { farming: 30 },
    grantItems: { gold: 10 },
  },
  {
    id: 'stone_age',
    name: 'Stone Age',
    description: `Craft a pickaxe at your workbench. Then go to the Old Quarry, east of your camp. Buy the ${LAND_TIERS[1].name} deed there (${LAND_TIERS[1].cost} gold) and mine stone from the boulders.`,
    objectives: [
      { id: 'pick', label: 'Craft a Pickaxe', kind: 'craft', target: 'pickaxe', count: 1 },
      { id: 'mine', label: 'Mine 6 stone', kind: 'gather', target: 'stone', count: 6 },
    ],
    rewardText: 'Unlocks Mining',
    xp: { mining: 50 },
    unlocks: ['mining'],
    grantItems: { gold: 16 },
  },
  {
    id: 'forge_ahead',
    name: 'Forge Ahead',
    description: `Build a forge and smelt your first iron bars. You find iron ore in some of the boulders in the Old Quarry. There is much more in the Iron Seam, south of it, but you need the ${LAND_TIERS[2].name} deed to mine there (${LAND_TIERS[2].cost} gold).`,
    objectives: [
      { id: 'forge', label: 'Build a Forge', kind: 'build', target: 'forge', count: 1 },
      { id: 'bars', label: 'Smelt 3 iron bars', kind: 'craft', target: 'iron_bar', count: 3 },
    ],
    rewardText: 'Unlocks Smithing',
    xp: { smithing: 70 },
    unlocks: ['smithing'],
    grantItems: { gold: 20 },
  },
  {
    // Phase 20 travel beat: iron freshly smelted, Richard summons you to
    // his own field to see what the new smith is made of.
    id: 'audience_lists',
    name: 'An Audience at the Lists',
    description: 'Richard the Strong trains knights at the Tourney Grounds. Go there and talk to him.',
    objectives: [
      { id: 'go', label: 'Travel to the Tourney Grounds', kind: 'visit', target: 'template-02', count: 1 },
      { id: 'meet', label: 'Talk to Richard the Strong', kind: 'talk', target: 'richard', count: 1 },
    ],
    rewardText: 'Combat XP and the respect of the Master-at-Arms',
    xp: { combat: 50 },
    grantItems: { gold: 12 },
  },
  {
    id: 'gone_fishing',
    name: 'Gone Fishing',
    description: 'Knights get hungry too. Craft a fishing rod, catch some fish in the pond and cook them.',
    objectives: [
      { id: 'rod', label: 'Craft a Fishing Rod', kind: 'craft', target: 'fishing_rod', count: 1 },
      { id: 'catch', label: 'Catch 3 fish', kind: 'gather', target: 'fish', count: 3 },
      { id: 'cook', label: 'Cook 2 fish', kind: 'craft', target: 'cooked_fish', count: 2 },
    ],
    rewardText: 'A lot of Fishing XP',
    xp: { fishing: 80 },
    grantItems: { gold: 22 },
  },
  {
    id: 'squires_errand',
    name: "Squire's Errand",
    description: 'Show what you can do: build walls to protect your homestead.',
    objectives: [
      { id: 'walls', label: 'Build 3 wall sections (palisade or castle wall)', kind: 'build', target: 'anywall', count: 3 },
    ],
    rewardText: 'Building XP',
    xp: { building: 90 },
    grantItems: { gold: 26 },
  },
  {
    id: 'knights_arms',
    name: "Knight's Arms",
    description: 'Make a sword and a shield fit for a knight.',
    objectives: [
      { id: 'sword', label: 'Make a Knight Sword', kind: 'craft', target: 'sword', count: 1 },
      { id: 'shield', label: 'Make a Kingdom Shield', kind: 'craft', target: 'shield', count: 1 },
    ],
    rewardText: 'The right to build a keep, and knighthood once you have 16 skill levels in all',
    xp: { smithing: 120 },
    unlocks: ['keep'],
    grantItems: { gold: 34 },
  },
  {
    // Phase 20 travel beat: knighted at last — the King himself will
    // receive you at his castle before you raise a keep of your own.
    id: 'royal_summons',
    name: 'The Royal Summons',
    description: "King Leo wants to see you at the King's Approach. Go there by day and talk to him.",
    objectives: [
      { id: 'go', label: "Travel to the King's Approach", kind: 'visit', target: 'template-01', count: 1 },
      { id: 'meet', label: 'Talk to King Leo', kind: 'talk', target: 'king', count: 1 },
    ],
    rewardText: "Gold and the King's blessing",
    xp: { combat: 40 },
    grantItems: { gold: 25 },
  },
  {
    id: 'paladins_keep',
    name: "Paladin's Keep",
    description: 'Build a Castle Foundation ({build}) and start your own Grand Keep on it.',
    objectives: [{ id: 'keep', label: 'Build a Castle Foundation for your Grand Keep', kind: 'build', target: 'keep', count: 1 }],
    rewardText: 'Gold from the King, and the rank of Paladin once you have 28 skill levels in all',
    xp: { building: 200 },
    grantItems: { gold: 60 },
  },
  // ---- the war between King Leo and Cedric (game/war.ts). Whom the player serves in it is theirs to choose, and may change up to
  // the last battle, so nothing here may say so.
  {
    id: 'drums_of_war',
    name: 'The Drums of War',
    description: 'King Leo and Cedric both want the whole realm, and every place in it has to choose. Open your lore book ({lore}) and see on the page "The realm" who holds what. Then show that your own home can stand: beat back a raid, or burn down a camp of outlaws.',
    objectives: [
      { id: 'look', label: 'Look at the page "The realm" in your lore book', kind: 'event', target: 'realm', count: 1 },
      { id: 'stand', label: 'Beat back a raid, or burn down a camp of outlaws', kind: 'event', target: 'raidWon|cedricRouted|settlementWon|campBurned', count: 1 },
    ],
    rewardText: 'Combat XP and gold',
    xp: { combat: 80 },
    grantItems: { gold: 40 },
  },
  {
    id: 'those_between',
    name: 'Those in Between',
    description: 'Outlaws rob both sides, and the people between them suffer most. Win those people over: burn down a camp of outlaws, and do an errand for somebody who lives away from your home. The travel map shows you where people live.',
    objectives: [
      { id: 'camp', label: 'Burn down a camp of outlaws', kind: 'event', target: 'campBurned', count: 1 },
      { id: 'help', label: 'Do 2 errands for people who live in the realm', kind: 'event', target: 'errand', count: 2 },
    ],
    rewardText: 'Combat XP and gold',
    xp: { combat: 100 },
    grantItems: { gold: 60 },
  },
  {
    id: 'border_guard',
    name: 'Guards on the Border',
    description: 'You cannot be everywhere at once. Found a settlement if you have none yet: Fenwick at the Old Ruins, Torvald at the Frozen Pass and Garrick at the Siege Camp can help you. Then send 2 of your defenders there from the roster ({roster}).',
    objectives: [{ id: 'guards', label: 'Have 2 defenders on guard in your settlements', kind: 'held', target: 'guards', count: 2 }],
    rewardText: 'Building XP and gold',
    xp: { building: 120 },
    grantItems: { gold: 80 },
  },
  {
    id: 'five_banners',
    name: 'Five Banners',
    description: 'Win the realm over. Whoever founds a settlement, does errands for people and drives off the outlaws near them brings a place over to their side. Your lore book shows how each one stands.',
    objectives: [{ id: 'places', label: 'Have 5 of the 8 places of the realm on your side', kind: 'held', target: 'places', count: 5 }],
    rewardText: 'Combat XP and gold',
    xp: { combat: 150 },
    grantItems: { gold: 120 },
  },
  {
    id: 'bulls_castle',
    name: "The Bull's Castle",
    description: "Whoever holds the Rival Castle decides the war, and those who hold it now are not on your side. Ride there and set up your siege camp beside the way to its gate. A ram is waiting for you, and you can set up the engines that you have built at home. Break the gate, and beat whoever comes out.",
    objectives: [{ id: 'castle', label: 'Take the Rival Castle', kind: 'held', target: 'castle', count: 1 }],
    rewardText: 'The castle, 250 gold and Combat XP',
  },
  {
    id: 'last_battle',
    name: 'The Last Battle',
    description: 'Both sides are gathering, and the war ends in one last battle. Ride to the Tourney Grounds and sound the horn at the banner on the field. You fight for whomever you serve when it sounds: King Leo, Cedric the Bull, or your own house if you have sworn to nobody. The more places are on your side, the more soldiers come, and the guards of your homestead come too.',
    objectives: [{ id: 'ending', label: 'Win the last battle', kind: 'held', target: 'ending', count: 1 }],
    rewardText: 'Peace, 500 gold and a new title',
  },
];
